import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { useSyncExternalStore } from 'react';
import { client } from './client';
import { Row, day } from './calc';

export type Q = { table: string; op: 'insert' | 'update'; row: Row; farm: string; error?: string };
export type Farm = { id: string; name: string; role: string };
type S = { ready: boolean; user: string | null; farm: Farm | null; data: Record<string, Row[]>; queue: Q[]; device: string };
let s: S = { ready: false, user: null, farm: null, data: {}, queue: [], device: '' };
const subs = new Set<() => void>();
const set = (p: Partial<S>) => { s = { ...s, ...p }; subs.forEach(f => f()); AsyncStorage.setItem('state', JSON.stringify({ ...s, ready: undefined })).catch(() => {}); };
export const useStore = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => s);
export const get = () => s;
export const uuid = () => Crypto.randomUUID();
export async function hydrate() { const raw = await AsyncStorage.getItem('state'); const p = raw ? JSON.parse(raw) : {}; set({ ...p, device: p.device || uuid(), ready: true }); }
export const setUser = (user: string | null) => set({ user });
export const setFarm = (farm: Farm | null) => set({ farm, data: {} });
export async function signOut() { await client().auth.signOut(); set({ user: null, farm: null, data: {}, queue: [] }); }

const DAILY = ['egg_logs', 'store_receipts', 'feed_issues'];
export function rows(t: string): Row[] {
  if (!s.farm) return [];
  const all = [...(s.data[t] || [])];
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
  } finally { busy = false; }
}
export async function refresh() {
  await sync();
  const f = s.farm; if (!f) return;
  const pull = async (t: string, fn?: (q: any) => any) => { try { let q: any = client().from('poultry_' + t).select('*').eq('farm_id', f.id); if (fn) q = fn(q); const r = await q; return r.error ? null : ([t, r.data] as const); } catch { return null; } };
  const res = await Promise.all([pull('house_status'), pull('egg_logs', q => q.eq('log_date', day())), pull('store_receipts', q => q.eq('log_date', day())), pull('feed_issues', q => q.eq('log_date', day())), pull('mortality', q => q.gte('log_date', day(-6))), pull('vaccinations', q => q.order('due_date')), pull('daily_checks', q => q.eq('log_date', day()))]);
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
