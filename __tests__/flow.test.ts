import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { setClient } from '../src/client';
import { add, dropQueued, every, get, hydrate, refresh, rows, setFarm, setUser, sync } from '../src/store';
import { alerts, day, layRate, feedTypeOf, cumMortalityPct } from '../src/calc';

const b = (o: any) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (n: number) => { const d = b({ alg: 'HS256' }) + '.' + b({ sub: '00000000-0000-0000-0000-00000000000' + n, role: 'authenticated' }); return d + '.' + crypto.createHmac('sha256', '0123456789012345678901234567890123456789').update(d).digest('base64url'); };
const as = (n: number) => setClient(createClient('http://localhost:3999', 'k', { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (u: any, o: any = {}) => { const h = new Headers(o.headers); h.set('Authorization', 'Bearer ' + jwt(n)); return fetch(String(u).replace('/rest/v1', ''), { ...o, headers: h }); } } }));

test('owner then attendant: save offline queue, sync, alerts', async () => {
  await hydrate(); setUser('u'); as(1);
  setFarm({ id: 'f', name: 'Layers', role: 'owner' });
  const { createClient: _c } = require('@supabase/supabase-js'); void _c;
  const { client } = require('../src/client');
  const h = await client().from('poultry_houses').insert({ farm_id: 'f', name: 'House 1', placement_date: '2026-01-01', placement_age_days: 14, birds_paid: 4600, bonus_birds: 0 }).select().single();
  expect(h.error).toBeNull();
  expect((await client().from('poultry_batches').insert({ id: 'bt1', farm_id: 'f', name: 'T1', bird_type: 'layers', placed_on: '2026-01-01', age_on_arrival_days: 14, birds_placed: 4600 })).error).toBeNull();
  expect((await client().from('poultry_batch_moves').insert({ farm_id: 'f', batch_id: 'bt1', to_house_id: h.data.id, birds: 4600, move_date: '2026-01-01', kind: 'placement' })).error).toBeNull();
  await refresh();
  expect(rows('house_status').find(x => x.id === h.data.id)!.live_birds).toBe(4600);
  expect((await client().rpc('poultry_set_staff', { p_farm: 'f', p_email: 'att@x.co', p_role: 'attendant' })).error).toBeNull();
  as(2); setFarm({ id: 'f', name: 'Layers', role: 'attendant' });
  const hid = h.data.id;
  add('egg_logs', { house_id: hid, log_date: day(), full_trays: 130, loose_eggs: 0, cracked_eggs: 0 });
  add('mortality', { house_id: hid, log_date: day(), deaths: 3, culls: 0, cause: 'disease' });
  expect(rows('egg_logs')).toHaveLength(1);
  await sync();
  expect(get().queue).toHaveLength(0);
  expect(rows('egg_logs')).toHaveLength(1);   // stays visible after it is sent
  await refresh();
  expect(rows('house_status').find(x => x.id === hid)!.live_birds).toBe(4597);
  expect(layRate(rows('house_status').filter(x => x.id === hid), rows('egg_logs'))).toBeGreaterThan(80);
  const bad = add('egg_logs', { house_id: hid, log_date: day(), full_trays: 5, loose_eggs: 40, cracked_eggs: 0 });
  await sync();
  expect(get().queue[0].error).toMatch(/check/i);   // database rejects it, record is kept with the reason
  expect(bad.id).toBeTruthy();
  dropQueued(get().queue[0]);   // owner discards the rejected record
  as(1); setFarm({ id: 'f', name: 'Layers', role: 'owner' });
  await refresh();
  add('store_receipts', { house_id: hid, log_date: day(), trays_received: 126 });
  expect(await every('egg_logs')).toHaveLength(1);
  const a = alerts({ houses: rows('house_status').filter(x => x.id === hid), eggs: rows('egg_logs'), receipts: rows('store_receipts'), issues: [], vaccinations: [], boss: true });
  expect(a[0].text).toMatch(/collected 130 trays, store received 126/);
  expect(feedTypeOf(400)).toBe('layers_mash');
});

import * as R from '../src/reports';
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
test('stock check, credit, profit, exports', async () => {
  const { client } = require('../src/client');
  as(1); setFarm({ id: 'f', name: 'Layers', role: 'owner' });
  const h = (await client().from('poultry_houses').insert({ farm_id: 'f', name: 'House 2', placement_date: '2026-01-01', placement_age_days: 14, birds_paid: 1000, bonus_birds: 0 }).select().single()).data;
  for (const [e, r] of [['store@x.co', 'storekeeper'], ['seller@x.co', 'seller']]) expect((await client().rpc('poultry_set_staff', { p_farm: 'f', p_email: e, p_role: r })).error).toBeNull();
  as(3); setFarm({ id: 'f', name: 'Layers', role: 'storekeeper' });
  add('egg_counts', { count_date: day(), trays: 10 }); add('feed_ledger', { entry_date: day(), entry_type: 'count', feed_type: 'layers_mash', bags: 50 });
  await sync(); await wait(30);
  add('store_receipts', { house_id: h.id, log_date: day(), trays_received: 128 });
  add('feed_ledger', { entry_date: day(), entry_type: 'purchase', feed_type: 'layers_mash', bags: 100, cost_kes: 300000 });
  add('feed_issues', { house_id: h.id, log_date: day(), feed_type: 'layers_mash', bags: 11 });
  await sync(); await wait(30);
  as(4); setFarm({ id: 'f', name: 'Layers', role: 'seller' });
  add('sales', { sale_date: day(), receipt_no: 'T-1', trays: 20, unit_price_kes: 360, payment_method: 'credit', buyer_name: 'Ann' });
  add('credit_payments', { paid_date: day(), buyer_name: 'ann ', amount_kes: 200, payment_method: 'mpesa' });
  await sync(); await wait(30);
  expect(get().queue).toHaveLength(0);
  as(3); setFarm({ id: 'f', name: 'Layers', role: 'storekeeper' });
  add('egg_counts', { count_date: day(), trays: 115 }); add('feed_ledger', { entry_date: day(), entry_type: 'count', feed_type: 'layers_mash', bags: 137 });
  await sync(); expect(get().queue).toHaveLength(0);
  as(1); setFarm({ id: 'f', name: 'Layers', role: 'owner' });
  const stock = await R.stockCheck();
  expect(stock[0].lines!.find(l => l[0] === 'Result')![1]).toBe('Missing 3');
  expect(stock.find(b => b.title?.startsWith('layers'))!.lines!.find(l => l[0] === 'Result')![1]).toBe('Missing 2');
  expect((await R.credit())[0].lines![0][1]).toBe('KES 7,000');
  expect((await R.profit(0)).blocks[0].lines!.find(l => l[0] === 'Net profit')![1]).toBe('KES -25,800');
  expect((await R.buildReport('ledger', day(), day(), '')).body[0][3]).toBe('Ann');
  for (const k of ['shrink', 'prod', 'ledger', 'pnl', 'vet']) { const t = await R.buildReport(k, day(-3), day(), ''); expect(t.body.every(r => r.length === t.head.length)).toBe(true); }
  expect((await R.performance()).length).toBeGreaterThan(1);
  expect((await R.audit()).length).toBeGreaterThan(1);
  expect(R.toCsv({ head: ['a'], body: [['=1+1']] })).toContain("\"'=1+1\"");
  expect(R.toHtml('t<', { head: ['<b>'], body: [['x']] })).not.toContain('<b>');
});

import { batchSummary, daySummary, buildReport } from '../src/reports';
import { slipText } from '../src/print';
import { restWindow, flagOn } from '../src/calc';
import { settings as farmSettings } from '../src/store';
test('batch life: place, move, daily log, sell, close, rest, reports', async () => {
  const { client } = require('../src/client');
  const ok = async (p: any, what: string) => { const r = await p; expect([what, r.error?.message]).toEqual([what, undefined]); return r; };
  as(1); setFarm({ id: 'f', name: 'Layers', role: 'owner' });
  await ok(client().from('poultry_farm_settings').insert({ farm_id: 'f', enable_temp_log: true, enable_green_feed: true, enable_biosecurity_signoff: true, enable_rotation_milestones: true }), 'settings');
  await ok(client().from('poultry_rooms').insert({ id: 'rm1', farm_id: 'f', name: 'Room 1' }), 'room');
  await ok(client().from('poultry_rooms').insert({ id: 'rm2', farm_id: 'f', name: 'Room 2', enable_temp_log: false, enable_green_feed: false }), 'room 2');
  await ok(client().from('poultry_houses').insert([{ id: 'sa', farm_id: 'f', name: 'Sec A', room_id: 'rm1', length_m: 10, width_m: 5 }, { id: 'sb', farm_id: 'f', name: 'Sec B', room_id: 'rm2' }]), 'sections');
  await ok(client().from('poultry_batches').insert({ id: 'bb', farm_id: 'f', name: 'Broilers 1', bird_type: 'broiler', placed_on: day(-20), age_on_arrival_days: 1, birds_placed: 500, chick_cost_kes: 25000 }), 'batch');
  await ok(client().from('poultry_batch_moves').insert({ farm_id: 'f', batch_id: 'bb', to_house_id: 'sa', birds: 500, move_date: day(-20), kind: 'placement' }), 'placement');
  await ok(client().rpc('poultry_set_staff', { p_farm: 'f', p_email: 'att@x.co', p_role: 'attendant' }), 'staff');
  await refresh();
  const A = () => rows('house_status').find(h => h.id === 'sa')!, B = () => rows('house_status').find(h => h.id === 'sb')!;
  expect([A().live_birds, A().bird_type, A().batch_name]).toEqual([500, 'broiler', 'Broilers 1']);

  // attendant moves 200 birds offline, sees it straight away, sends it twice
  as(2); setFarm({ id: 'f', name: 'Layers', role: 'attendant' }); await refresh();
  const mv = add('batch_moves', { batch_id: 'bb', from_house_id: 'sa', to_house_id: 'sb', birds: 200, move_date: day(), kind: 'transfer' });
  expect([A().live_birds, B().live_birds]).toEqual([300, 200]);
  await sync(); expect(get().queue).toHaveLength(0);
  expect((await client().from('poultry_batch_moves').insert({ ...mv, farm_id: 'f' })).error).toBeNull();   // resend: harmless
  expect((await client().from('poultry_batch_moves').select('id').eq('batch_id', 'bb')).data).toHaveLength(2);
  await refresh(); expect([A().live_birds, B().live_birds, B().batch_id, B().age_days]).toEqual([300, 200, 'bb', 21]);
  add('batch_moves', { batch_id: 'bb', from_house_id: 'sa', to_house_id: 'sb', birds: 999, move_date: day(), kind: 'transfer' }); await sync();
  expect(get().queue[0].error).toMatch(/Only 300 birds/); dropQueued(get().queue[0]);

  // daily log in a room with the flags on, then one with them off; deaths follow the batch
  add('daily_logs', { house_id: 'sa', log_date: day(), temp_morning_c: 24, temp_evening_c: 31, mash_kg: 40, green_kg: 8, water_l: 120, litter_state: 'damp', wet_litter_replaced: true });
  add('daily_logs', { house_id: 'sb', log_date: day(), mash_kg: 30, green_kg: 0, litter_state: 'dry' });
  add('mortality', { house_id: 'sb', log_date: day(), deaths: 20, culls: 0, cause: 'disease' }); add('mortality', { house_id: 'sa', log_date: day(), deaths: 5, culls: 0, cause: 'disease' });
  add('daily_checks', { house_id: 'sa', log_date: day(), all_normal: true, biosecurity_signed: true });
  await sync(); expect(get().queue).toHaveLength(0); await refresh();
  expect(A().lost_total).toBe(25); expect(cumMortalityPct(A().birds_placed, A().lost_total)).toBe(5);

  // owner: expenses, partial sales, closing too early, closing properly
  as(1); setFarm({ id: 'f', name: 'Layers', role: 'owner' }); await refresh();
  add('expenses', { category: 'heating_power', amount_kes: 4000, batch_id: 'bb', expense_date: day() }); add('expenses', { category: 'dressing_transport', amount_kes: 1500, batch_id: 'bb', expense_date: day() });
  add('bird_sales', { house_id: 'sa', batch_id: 'bb', birds: 200, price_per_bird_kes: 450, amount_kes: 90000, dress_out_cost_kes: 2000, avg_weight_kg: 2, buyer_name: 'Hotel', sale_date: day() });
  await sync(); expect(get().queue).toHaveLength(0);
  const sale = (await client().from('poultry_bird_sales').select('*').eq('batch_id', 'bb')).data![0]; expect(Number(sale.amount_kes)).toBe(90000);
  let e = await batchSummary((await client().from('poultry_batches').select('*').eq('id', 'bb').single()).data);
  expect([e.birdRevenue, e.other, e.dressOut, e.chick, e.profit, e.birdsSold, e.mortalityPct]).toEqual([90000, 5500, 2000, 25000, 57500, 200, 5]);
  expect(e.fcr).toBeNull();   // no feed issued to this batch yet
  const early = await client().rpc('poultry_close_batch', { p_batch: 'bb', p_date: day(), p_fcr: null, p_profit: 1 });
  expect(early.error!.message).toMatch(/275 birds are still alive/);
  add('bird_sales', { house_id: 'sa', batch_id: 'bb', birds: 95, price_per_bird_kes: 450, amount_kes: 1, sale_date: day() });
  add('bird_sales', { house_id: 'sb', batch_id: 'bb', birds: 180, price_per_bird_kes: 450, amount_kes: 1, sale_date: day() });
  await sync(); expect(get().queue).toHaveLength(0);
  e = await batchSummary((await client().from('poultry_batches').select('*').eq('id', 'bb').single()).data);
  expect([e.birdRevenue, e.birdsSold]).toEqual([90000 + 45000 + 78750 - 0, 475]);
  await ok(client().rpc('poultry_close_batch', { p_batch: 'bb', p_date: day(), p_fcr: 1.9, p_profit: e.profit }), 'close');
  await refresh();
  const closed = (await client().from('poultry_batches').select('*').eq('id', 'bb').single()).data;
  expect([closed.status, Number(closed.final_mortality_pct), Number(closed.final_fcr), closed.final_birds_sold]).toEqual(['closed', 5, 1.9, 475]);
  expect((await client().from('poultry_batches').update({ final_profit_kes: 1 }).eq('id', 'bb')).error!.message).toMatch(/locked/);
  expect(restWindow(rows('rooms').find(r => r.id === 'rm1'), farmSettings())).toEqual(expect.objectContaining({ daysLeft: 28, ready: false }));
  expect(restWindow(rows('rooms').find(r => r.id === 'rm2'), farmSettings())!.daysLeft).toBe(28);
  expect(rows('house_status').filter(h => ['sa', 'sb'].includes(h.id)).map(h => h.batch_id)).toEqual([null, null]);
  expect(await every('audit_log')).toHaveLength(0);   // system changes are not edits

  // summaries follow the flags and the size
  const sets = farmSettings(), room1 = rows('rooms').find(r => r.id === 'rm1'), room2 = rows('rooms').find(r => r.id === 'rm2');
  const sa = { id: 'sa', name: 'Sec A', batch_id: 'bb', batch_name: 'Broilers 1', bird_type: 'broiler', age_days: 35, live_birds: 100, length_m: 10, width_m: 5, birds_placed: 500, lost_total: 26 };
  const log = { mash_kg: 40, green_kg: 8, temp_morning_c: 24, temp_evening_c: 31, water_l: 120, litter_state: 'damp', wet_litter_replaced: true, logged_by: 'abcdef123', logged_at: '2026-12-20T07:05:00Z' };
  const buys = [{ entry_type: 'purchase', bags: 100, cost_kes: 300000 }];
  const full = daySummary({ farm: 'Layers', date: '2026-12-20', section: sa, log, check: { biosecurity_signed: true, logged_by: 'abcdef123', logged_at: '2026-12-20T07:10:00Z' }, settings: sets, room: room1, feedBuys: buys, people: { abcdef123: 'att@x.co' } });
  const text = (x: typeof full) => x.lines.map(l => l.join(' ')).join('\n');
  expect(text(full)).toMatch(/Density 2\/m2 Safe/); expect(text(full)).toMatch(/Mortality to date 5.2%/); expect(text(full)).toMatch(/Temp AM \/ PM 24 \/ 31 C/); expect(text(full)).toMatch(/Green feed 8 kg \(17%\)/); expect(text(full)).toMatch(/Mash saved KES 480/); expect(text(full)).toMatch(/Logged by att@x.co/); expect(text(full)).toMatch(/Biosecurity signed att@x.co/);
  expect(full.alerts).toEqual(['Mortality 5.2% is above 5%']);
  const young = daySummary({ farm: 'Layers', date: '2026-12-20', section: { ...sa, age_days: 21 }, log, settings: sets, room: room1, feedBuys: buys });
  expect(young.alerts).toContain('Do not give green feed to chicks under 4 weeks.');
  const bare = daySummary({ farm: 'Layers', date: '2026-12-20', section: { ...sa, length_m: null, width_m: null, lost_total: 0, name: 'A very long section name that needs wrapping on paper' }, log: { mash_kg: 30, green_kg: 0 }, settings: null, room: room2, feedBuys: [] });
  expect(text(bare)).not.toMatch(/Density|Temp|Green|Biosecurity|Logged by|Water|Litter|Mash saved/); expect(bare.alerts).toEqual([]);
  const none = daySummary({ farm: 'Layers', date: '2026-12-20', section: { id: 'x', name: 'Empty', live_birds: 0, age_days: 3, bird_type: 'layers' } });
  expect(text(none)).toMatch(/Daily log not recorded/);
  for (const sm of [full, bare, none]) expect(Math.max(...slipText(sm).map(l => l.length))).toBeLessThanOrEqual(32);
  expect(slipText(full).join('\n')).toMatch(/Powered by Agrisols Systems/);

  // the export drops columns the farm does not use
  const d1 = await buildReport('daily', day(), day(), '');
  expect(d1.head).toEqual(expect.arrayContaining(['Density now (birds/m2)', 'Temp AM C', 'Green kg', 'Mash saved KES', 'Biosecurity signed', 'Logged by'])); expect(d1.body.length).toBe(2); expect(d1.body.every(r => r.length === d1.head.length)).toBe(true);
  expect(d1.body.find(r => r[1] === 'Sec A')![d1.head.indexOf('Biosecurity signed')]).toBe('yes'); expect(d1.body.find(r => r[1] === 'Sec A')![d1.head.indexOf('Logged by')]).toBe('att@x.co');
  const d2 = await buildReport('daily', day(), day(), 'sb');
  expect(d2.body).toHaveLength(1); expect(d2.head).not.toContain('Temp AM C'); expect(d2.head).not.toContain('Green kg'); expect(d2.head).not.toContain('Density now (birds/m2)');
  const bt = await buildReport('batch', '2000-01-01', '2100-01-01', ''); expect(bt.body.find(r => r[0] === 'Broilers 1')![bt.head.indexOf('Status')]).toBe('closed');
  expect(flagOn('enable_temp_log', room2, sets)).toBe(false);
});
