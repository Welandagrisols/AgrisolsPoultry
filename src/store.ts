import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { useSyncExternalStore } from 'react';
import { client } from './client';
import { Row, day } from './calc';

export type Q = { table: string; op: 'insert' | 'update'; row: Row; farm: string; error?: string };
export type Farm = { id: string; name: string; role: string };
type S = { version?: number; ready: boolean; user: string | null; farm: Farm | null; data: Record<string, Row[]>; queue: Q[]; device: string };
let s: S = { ready: false, user: null, farm: null, data: {}, queue: [], device: '' };
const subs = new Set<() => void>();
const set = (p: Partial<S>) => { s = { ...s, ...p }; subs.forEach(f => f()); AsyncStorage.setItem('state', JSON.stringify({ ...s, ready: undefined })).catch(() => {}); };
export const useStore = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => s);
export const get = () => s;
export const uuid = () => Crypto.randomUUID();
export const STATE_VERSION = 2;
const NEW_TABLES = ['rooms', 'farm_settings', 'batches', 'daily_logs'];
// Older saved states keep working: missing tables get empty lists and broken queue items are dropped.
export function migrate(p: any): Partial<S> {
  const o: any = p && typeof p === 'object' ? { ...p } : {};
  o.data = o.data && typeof o.data === 'object' ? { ...o.data } : {};
  for (const t of NEW_TABLES) if (!Array.isArray(o.data[t])) o.data[t] = [];
  o.queue = (Array.isArray(o.queue) ? o.queue : []).filter((q: any) => q && typeof q.table === 'string' && q.row && typeof q.row.id === 'string' && q.farm).map((q: any) => ({ op: 'insert', ...q }));
  o.version = STATE_VERSION;
  return o;
}
export async function hydrate() { let p: any = {}; try { const raw = await AsyncStorage.getItem('state'); p = raw ? JSON.parse(raw) : {}; } catch { p = {}; } const m = migrate(p); set({ ...m, device: m.device || uuid(), ready: true }); }
export const setUser = (user: string | null) => set({ user });
export const setFarm = (farm: Farm | null) => set({ farm, data: {} });
export async function signOut() { await client().auth.signOut(); set({ user: null, farm: null, data: {}, queue: [] }); }

const DAILY = ['egg_logs', 'store_receipts', 'feed_issues', 'daily_logs'];
const SECTION_DEFAULTS = { bird_type: 'layers', length_m: null, width_m: null, room_id: null, batch_id: null, batch_name: null, birds_placed: 0, lost_total: 0, incubation_started_on: null };
export function rows(t: string): Row[] {
  if (!s.farm) return [];
  const all = [...(s.data[t] || [])].map(r => (t === 'house_status' ? { ...SECTION_DEFAULTS, ...r } : r));
  if (t === 'house_status') {   // show unsent moves, deaths and sales straight away
    for (const q of s.queue) {
      if (q.op !== 'insert' || q.farm !== s.farm.id) continue;
      const adj = (id: string | null | undefined, n: number) => { const x = all.find(r => r.id === id); if (x) x.live_birds = Number(x.live_birds) + n; };
      if (q.table === 'batch_moves') { adj(q.row.from_house_id, -q.row.birds); adj(q.row.to_house_id, q.row.birds); const d = all.find(r => r.id === q.row.to_house_id); if (d && !d.batch_id) { d.batch_id = q.row.batch_id; } }
      else if (q.table === 'mortality') adj(q.row.house_id, -(q.row.deaths + (q.row.culls || 0)));
      else if (q.table === 'bird_sales' && q.row.house_id) adj(q.row.house_id, -q.row.birds);
    }
    return all;
  }
  for (const q of s.queue.filter(q => q.table === t && q.farm === s.farm!.id)) { const i = all.findIndex(r => r.id === q.row.id); if (i < 0) all.push(q.row); else all[i] = { ...all[i], ...q.row }; }
  return DAILY.includes(t) ? all.filter(r => r.log_date === day()) : all;
}
export function add(table: string, row: Row, op: 'insert' | 'update' = 'insert'): Row {
  if (op === 'insert') row = { id: uuid(), farm_id: s.farm!.id, device_id: s.device, device_time: new Date().toISOString(), ...row };
  set({ queue: [...s.queue, { table, op, row, farm: s.farm!.id }] });
  return row;
}
export const dropQueued = (q: Q) => set({ queue: s.queue.filter(x => x !== q) });

let busy = false;
export async function sync() {
  if (busy || !s.queue.length) return;
  busy = true;
  try {
    const batch = [...s.queue], keep: Q[] = [], data = { ...s.data };
    let stop = false;
    for (const q of batch) {
      if (stop) { keep.push(q); continue; }
      let error: any = null, d: any = null;
      try {
        const t = client().from('poultry_' + q.table);
        if (q.op === 'update') { const r = await t.update(q.row).eq('id', q.row.id).select(); error = r.error; d = r.data; } else error = (await t.insert(q.row)).error;
      } catch (e: any) { error = { message: String(e?.message || e) }; }
      if (error && error.code !== '23505') { keep.push({ ...q, error: error.message }); if (!error.code) stop = true; continue; }
      if (q.op === 'update' && !d?.length) { keep.push({ ...q, error: 'Not allowed or already done' }); continue; }
      if (q.farm === s.farm?.id) { const l = [...(data[q.table] || [])], i = l.findIndex(r => r.id === q.row.id); if (i < 0) l.push(q.row); else l[i] = { ...l[i], ...q.row }; data[q.table] = l; }
    }
    set({ queue: [...keep, ...s.queue.filter(x => !batch.includes(x))], data });
    if (batch.some(q => !keep.includes(q as any) && ['batch_moves', 'mortality', 'bird_sales'].includes(q.table))) await refreshSections();
  } finally { busy = false; }
}
async function refreshSections() {
  const f = s.farm; if (!f) return;
  try { const r = await client().from('poultry_house_status').select('*').eq('farm_id', f.id); if (!r.error && s.farm?.id === f.id) set({ data: { ...s.data, house_status: r.data } }); } catch { /* offline */ }
}
export async function refresh() {
  await sync();
  const f = s.farm; if (!f) return;
  const pull = async (t: string, fn?: (q: any) => any) => { try { let q: any = client().from('poultry_' + t).select('*').eq('farm_id', f.id); if (fn) q = fn(q); const r = await q; return r.error ? null : ([t, r.data] as const); } catch { return null; } };
  const res = await Promise.all([pull('house_status'), pull('egg_logs', q => q.eq('log_date', day())), pull('store_receipts', q => q.eq('log_date', day())), pull('feed_issues', q => q.eq('log_date', day())), pull('mortality', q => q.gte('log_date', day(-6))), pull('vaccinations', q => q.order('due_date')), pull('daily_checks', q => q.eq('log_date', day())), pull('rooms'), pull('farm_settings'), pull('batches'), pull('daily_logs', q => q.eq('log_date', day())), pull('feed_ledger', q => q.eq('entry_type', 'purchase'))]);
  const data = { ...s.data }; for (const x of res) if (x) data[x[0]] = x[1] as Row[];
  if (s.farm?.id === f.id) set({ data });
}
export async function every(t: string, fn: (q: any) => any = q => q): Promise<Row[]> {
  const out: Row[] = [];
  for (let i = 0; ; i += 1000) {
    const r = await fn(client().from('poultry_' + t).select('*').eq('farm_id', s.farm!.id)).order('id').range(i, i + 999);
    if (r.error) throw r.error; out.push(...r.data); if (r.data.length < 1000) return out;
  }
}

export const settings = (): Row | null => rows('farm_settings')[0] ?? null;
export const roomOf = (sec: Row | null | undefined): Row | null => (sec?.room_id ? rows('rooms').find(r => r.id === sec.room_id) ?? null : null);
