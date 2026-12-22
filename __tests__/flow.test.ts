import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { setClient } from '../src/client';
import { add, dropQueued, every, get, hydrate, refresh, rows, setFarm, setUser, sync } from '../src/store';
import { alerts, day, layRate, feedTypeOf } from '../src/calc';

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
