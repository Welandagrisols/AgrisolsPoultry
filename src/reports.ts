import { client } from './client';
import { Row, batchEconomics, day, eggsOf, kes, sum } from './calc';
import { every, get } from './store';

export type Block = { title?: string; lines?: [string, string][]; tone?: 'red' | 'amber'; text?: string; image?: string };
const farm = () => get().farm!;
const feedCost = (issues: Row[], buys: Row[]) => {
  let cost = 0, missing = false;
  for (const ft of new Set(issues.map(i => i.feed_type))) {
    const p = buys.filter(b => b.feed_type === ft && b.cost_kes != null && b.bags > 0);
    if (!p.length) missing = true; else cost += sum(issues.filter(i => i.feed_type === ft), i => i.bags) * sum(p, b => b.cost_kes) / sum(p, b => b.bags);
  }
  return { cost, missing };
};

export async function stockCheck(): Promise<Block[]> {
  const two = async (t: string, fn: (q: any) => any) => { const r = await fn(client().from('poultry_' + t).select('*').eq('farm_id', farm().id)).order('device_time', { ascending: false }).limit(2); if (r.error) throw r.error; return r.data as Row[]; };
  const check = async (name: string, [now, prev]: Row[], field: string, ins: [string, string, ((q: any) => any)?], outs: [string, string, ((q: any) => any)?]): Promise<Block> => {
    if (!prev) return { title: name, text: 'Needs two counts.' };
    const move = async ([t, col, f]: [string, string, ((q: any) => any)?]) => sum(await every(t, q => (f ? f(q) : q).gt('device_time', prev.device_time).lte('device_time', now.device_time)), r => r[col]);
    const i = await move(ins), o = await move(outs), exp = Number(prev[field]) + i - o, gap = exp - now[field];
    return { title: name, tone: gap ? 'red' : undefined, lines: [['Last count', String(prev[field])], ['Received', String(i)], ['Sold or issued', String(o)], ['Expected', String(exp)], ['Counted', String(now[field])], ['Result', gap > 0 ? 'Missing ' + gap : gap < 0 ? 'Extra ' + -gap : 'Balanced']] };
  };
  const out = [await check('Eggs (trays)', await two('egg_counts', q => q), 'trays', ['store_receipts', 'trays_received'], ['sales', 'trays', q => q.eq('status', 'valid')])];
  for (const ft of ['chick_mash', 'growers_mash', 'layers_mash']) {
    const of = (q: any) => q.eq('feed_type', ft);
    out.push(await check(ft.replace('_', ' ') + ' (bags)', await two('feed_ledger', q => of(q).in('entry_type', ['opening', 'count'])), 'bags', ['feed_ledger', 'bags', q => of(q).eq('entry_type', 'purchase')], ['feed_issues', 'bags', of]));
  }
  return out;
}

export async function profit(ago: number): Promise<{ title: string; blocks: Block[] }> {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - ago);
  const from = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; d.setMonth(d.getMonth() + 1);
  const to = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  const m = (c: string) => (q: any) => q.gte(c, from).lt(c, to);
  const [sales, birds, exp, issues, eggs, buys] = await Promise.all([every('sales', m('sale_date')), every('bird_sales', m('sale_date')), every('expenses', m('expense_date')), every('feed_issues', m('log_date')), every('egg_logs', m('log_date')), every('feed_ledger', q => q.eq('entry_type', 'purchase'))]);
  const { cost, missing } = feedCost(issues, buys), egg = sum(sales.filter(x => x.status === 'valid'), x => x.total_kes), bird = sum(birds, x => x.amount_kes), other = sum(exp, x => x.amount_kes), trays = sum(eggs, x => x.full_trays);
  return { title: from.slice(0, 7), blocks: [
    ...(missing ? [{ tone: 'red' as const, text: 'Some feed has no delivery cost, so profit is overstated.' }] : []),
    { lines: [['Egg sales', kes(egg)], ['Bird sales', kes(bird)], ['Feed used', kes(cost)], ['Other expenses', kes(other)], ['Net profit', kes(egg + bird - cost - other)], ['Trays collected', String(trays)], ['Cost per tray', trays ? kes((cost + other) / trays) : '–']] },
    { text: 'Egg sales include credit not yet paid. Chick or pullet purchase cost is not included.' }] };
}

export async function credit(): Promise<Block[]> {
  const [sales, pays] = await Promise.all([every('sales', q => q.eq('payment_method', 'credit').eq('status', 'valid')), every('credit_payments')]);
  const owed: Record<string, number> = {}, add = (n: string | null, v: number) => { const k = (n || 'Unnamed').trim().toLowerCase(); owed[k] = (owed[k] || 0) + v; };
  sales.forEach(x => add(x.buyer_name, Number(x.total_kes))); pays.forEach(x => add(x.buyer_name, -x.amount_kes));
  const list = Object.entries(owed).filter(x => Math.round(x[1])).sort((a, b) => b[1] - a[1]);
  return [{ title: 'Total owed', lines: [['All buyers', kes(sum(list, x => x[1]))]] }, ...list.map(([n, v]): Block => ({ lines: [[n, kes(v)]] }))];
}

export async function performance(): Promise<Block[]> {
  const week = (c: string) => (q: any) => q.gte(c, day(-6)).lte(c, day());
  const [houses, deaths, eggs, feed, weights, checks, status] = await Promise.all([every('houses', q => q.eq('is_active', true)), every('mortality'), every('egg_logs', week('log_date')), every('feed_issues', week('log_date')), every('weights'), every('daily_checks', q => q.eq('log_date', day())), every('house_status')]);
  const laying = status.filter(h => h.age_days >= 133), hens = sum(laying, h => h.live_birds);
  const chart: [string, string][] = [6, 5, 4, 3, 2, 1, 0].map(n => { const d = day(-n); return [d.slice(5), (hens ? Math.round(100 * sum(eggs.filter(e => e.log_date === d && laying.some(h => h.id === e.house_id)), eggsOf) / hens) : 0) + '%']; });
  const out: Block[] = [{ title: 'Lay rate, last 7 days', lines: chart }];
  for (const h of houses) {
    const mine = (a: Row[]) => a.filter(r => r.house_id === h.id), d = mine(deaths), f = mine(feed), st = status.find(x => x.id === h.id), placed = h.birds_paid + h.bonus_birds;
    const kg = 50 * sum(f, r => r.bags), trays = sum(mine(eggs), eggsOf) / 30, dd = new Set(f.map(r => r.log_date)).size, w = mine(weights).sort((a, b) => b.log_date.localeCompare(a.log_date))[0], c = mine(checks);
    out.push({ title: h.name, lines: [['Deaths and culls, 7 days', (100 * sum(d.filter(r => r.log_date >= day(-6)), r => r.deaths + r.culls) / placed).toFixed(2) + '%'], ['Since arrival', (100 * sum(d, r => r.deaths + r.culls) / placed).toFixed(2) + '%'], ['Feed per bird per day', dd && st?.live_birds ? Math.round(kg * 1000 / dd / st.live_birds) + ' g' : '–'], ['Feed per tray', trays ? (kg / trays).toFixed(2) + ' kg' : '–'], ['Last weight', w ? w.average_weight_g + ' g' + (w.target_weight_g ? ' / target ' + w.target_weight_g : '') : '–'], ['Daily check today', c.length ? (c.every(x => x.all_normal) ? 'All normal' : 'Problem noted') : 'Not done']] });
  }
  return out;
}

export async function audit(): Promise<Block[]> {
  const ed = await client().from('poultry_audit_log').select('*').eq('farm_id', farm().id).order('changed_at', { ascending: false }).limit(30);
  if (ed.error) throw ed.error;
  const out: Block[] = [{ title: 'Edits' }, ...(ed.data.length ? ed.data.map((a): Block => ({ title: `${a.table_name.replace('poultry_', '')} · ${new Date(a.changed_at).toLocaleString()} · user ${String(a.changed_by || '').slice(0, 6)}`, text: Object.keys(a.new_row).filter(k => JSON.stringify(a.new_row[k]) !== JSON.stringify(a.old_row[k])).map(k => `${k}: ${a.old_row[k]} → ${a.new_row[k]}`).join('\n') })) : [{ text: 'None' } as Block]), { title: 'Late entries, last 30 days' }];
  let late = 0;
  for (const t of ['egg_logs', 'store_receipts', 'feed_issues', 'mortality'])
    for (const r of await every(t, q => q.gte('log_date', day(-30))))
      if (Date.parse(r.logged_at) - Date.parse(r.log_date) > 2 * 864e5 || Date.parse(r.logged_at) - Date.parse(r.device_time) > 864e5) { late++; out.push({ tone: 'amber', text: `${t.replace('_', ' ')} dated ${r.log_date}, received ${new Date(r.logged_at).toLocaleString()}` }); }
  if (!late) out.push({ text: 'None' });
  return out;
}

export async function photos(): Promise<Block[]> {
  const r = await client().from('poultry_photos').select('*').eq('farm_id', farm().id).order('logged_at', { ascending: false }).limit(10);
  if (r.error) throw r.error;
  return r.data.length ? r.data.map((p): Block => ({ title: new Date(p.logged_at).toLocaleString(), image: p.image })) : [{ text: 'No photos yet' }];
}

// ---- export reports ----
export type Table = { head: string[]; body: (string | number)[][] };
export async function buildReport(k: string, from: string, to: string, house: string): Promise<Table> {
  if (k === 'daily') return dailyReport(from, to, house);
  if (k === 'batch') return batchReport();
  const between = (c: string) => (q: any) => q.gte(c, from).lte(c, to), mine = (a: Row[]) => (house ? a.filter(r => r.house_id === house) : a);
  const houses = await every('houses'), name = (id: string) => houses.find(h => h.id === id)?.name || '';
  const dates: string[] = []; for (let t = Date.parse(from); t <= Date.parse(to); t += 864e5) dates.push(new Date(t).toISOString().slice(0, 10));
  const on = (a: Row[], c: string, d: string) => a.filter(r => r[c] === d), r2 = (n: number) => Math.round(n * 100) / 100;
  if (k === 'ledger') {
    const s = await every('sales', between('sale_date'));
    return { head: ['Payment', 'Date', 'Receipt', 'Buyer', 'Trays', 'Price', 'KES', 'Status'], body: s.sort((a, b) => a.payment_method.localeCompare(b.payment_method) || a.sale_date.localeCompare(b.sale_date)).map(x => [x.payment_method, x.sale_date, x.receipt_no, x.buyer_name || '', x.trays, x.unit_price_kes, x.total_kes, x.status]) };
  }
  if (k === 'shrink') {
    const [eggs, rec, sales, issues, buys, edits] = await Promise.all([every('egg_logs', between('log_date')), every('store_receipts', between('log_date')), every('sales', between('sale_date')), every('feed_issues', between('log_date')), every('feed_ledger', between('entry_date')), every('audit_log', q => q.gte('changed_at', from).lte('changed_at', to + 'T23:59:59+03:00'))]);
    return { head: ['Date', 'Trays collected', 'Trays in store', 'Difference', 'Trays sold', 'Bags issued', 'Bags delivered', 'Edits'], body: dates.map(d => { const c = sum(on(eggs, 'log_date', d), r => r.full_trays), s = sum(on(rec, 'log_date', d), r => r.trays_received); return [d, c, s, c - s, sum(on(sales, 'sale_date', d).filter(x => x.status === 'valid'), r => r.trays), sum(on(issues, 'log_date', d), r => r.bags), sum(on(buys, 'entry_date', d).filter(x => x.entry_type === 'purchase'), r => r.bags), edits.filter(e => e.changed_at.slice(0, 10) === d).length]; }) };
  }
  if (k === 'prod') {
    const [deaths, eggs, feed] = await Promise.all([every('mortality'), every('egg_logs', between('log_date')), every('feed_issues', between('log_date'))]);
    const body: (string | number)[][] = [];
    for (const d of dates) for (const h of houses.filter(h => (!house || h.id === house) && h.placement_date <= d)) {
      const of = (a: Row[]) => a.filter(r => r.house_id === h.id), placed = h.birds_paid + h.bonus_birds, lost = sum(on(of(deaths), 'log_date', d), r => r.deaths + r.culls);
      const live = placed - sum(of(deaths).filter(r => r.log_date <= d), r => r.deaths + r.culls), e = on(of(eggs), 'log_date', d), trays = sum(e, r => r.full_trays), kg = 50 * sum(on(of(feed), 'log_date', d), r => r.bags);
      const age = h.placement_age_days + (Date.parse(d) - Date.parse(h.placement_date)) / 864e5;
      body.push([d, h.name, live, lost, r2(100 * lost / placed), trays, age >= 133 && live ? r2(100 * sum(e, eggsOf) / live) : '', kg, trays ? r2(kg / trays) : '']);
    }
    return { head: ['Date', 'House', 'Live birds', 'Deaths+culls', 'Mortality %', 'Trays', 'Lay %', 'Feed kg', 'Kg per tray'], body };
  }
  if (k === 'vet') {
    const [v, d] = await Promise.all([every('vaccinations', between('done_on')), every('mortality', between('log_date'))]);
    return { head: ['Date', 'House', 'Entry', 'Lot / number', 'Route', 'Withdrawal days', 'Recorded at'], body: [...mine(v).map(x => [x.done_on, name(x.house_id), x.vaccine, x.lot_number || '', x.route || '', x.withdrawal_days ?? '', x.logged_at]), ...mine(d).map(x => [x.log_date, name(x.house_id), 'Deaths/culls: ' + x.cause, x.deaths + x.culls, '', '', x.logged_at])].sort((a, b) => String(a[0]).localeCompare(String(b[0]))) as (string | number)[][] };
  }
  const [sales, birds, exp, issues, eggs, buys] = await Promise.all([every('sales', between('sale_date')), every('bird_sales', between('sale_date')), every('expenses', between('expense_date')), every('feed_issues', between('log_date')), every('egg_logs', between('log_date')), every('feed_ledger', q => q.eq('entry_type', 'purchase'))]);
  const { cost, missing } = feedCost(issues, buys), egg = sum(sales.filter(x => x.status === 'valid'), x => x.total_kes), bird = sum(birds, x => x.amount_kes), other = sum(exp, x => x.amount_kes), trays = sum(eggs, x => x.full_trays);
  return { head: ['Item', 'Value'], body: [['Egg sales KES', r2(egg)], ['Bird sales KES', r2(bird)], ['Feed used KES', r2(cost)], ['Other expenses KES', r2(other)], ['Net profit KES', r2(egg + bird - cost - other)], ['Trays collected', trays], ['Cost per tray KES', trays ? r2((cost + other) / trays) : ''], ...(missing ? [['Warning', 'Some feed has no delivery cost']] : [])] };
}
export const toCsv = (t: Table) => [t.head, ...t.body].map(row => row.map(c => { let v = String(c ?? ''); if (typeof c === 'string' && /^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }).join(',')).join('\r\n');
const esc = (s: any) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
export const toHtml = (title: string, t: Table) => `<html><body style="font-family:sans-serif;font-size:10px"><h3>Agrisols Systems: ${esc(title)}</h3><table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse;width:100%"><tr>${t.head.map(h => `<th style="background:#0F172A;color:#fff">${esc(h)}</th>`).join('')}</tr>${t.body.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></body></html>`;

// ---------- batches ----------
export async function batchSummary(b: Row) {
  const [offtake, expenses, feedIssues, feedBuys, eggs, eggSales, lostRows] = await Promise.all([
    every('bird_sales', q => q.eq('batch_id', b.id)), every('expenses', q => q.eq('batch_id', b.id)), every('feed_issues', q => q.eq('batch_id', b.id)),
    every('feed_ledger', q => q.eq('entry_type', 'purchase')), every('egg_logs', q => q.eq('batch_id', b.id)),
    every('sales', q => q.gte('sale_date', b.placed_on).lte('sale_date', b.closed_on || day())), every('mortality', q => q.eq('batch_id', b.id))]);
  return batchEconomics({ batch: b, offtake, expenses, feedIssues, feedBuys, eggs, eggSales, lost: sum(lostRows, r => r.deaths + r.culls) });
}

// ---------- daily control summary (used by the slip, print, share and the export) ----------
import { cumMortalityPct, density, DENSITY_LABEL, flagOn, greenCheck, mashPricePerKg, mashSaved, mortalityAlert, weeksOf } from './calc';
export type Summary = { title: string; lines: [string, string][]; alerts: string[] };
export function daySummary(o: { farm: string; date: string; section: Row; log?: Row | null; check?: Row | null; settings?: Row | null; room?: Row | null; feedBuys?: Row[]; people?: Record<string, string> }): Summary {
  const h = o.section, lines: [string, string][] = [], alerts: string[] = [], log = o.log ?? null, who = (id?: string | null) => (id ? o.people?.[id] || id.slice(0, 6) : '');
  const at = (t?: string | null) => (t ? new Date(t).toLocaleString('en-GB', { hour12: false }).slice(0, 17) : '');
  lines.push(['Section', h.name]);
  if (h.batch_id) lines.push(['Batch', `${h.batch_name || ''} ${h.bird_type} wk ${weeksOf(h.age_days)}`.trim()]);
  lines.push(['Live birds', String(h.live_birds)]);
  const d = density(h.live_birds, h.length_m, h.width_m);
  if (d) { lines.push(['Density', `${d.perM2}/m2 ${DENSITY_LABEL[d.status]}`]); if (d.status !== 'safe') alerts.push(`Density is ${DENSITY_LABEL[d.status].toLowerCase()}`); }
  if (h.birds_placed > 0) { const p = cumMortalityPct(h.birds_placed, h.lost_total); lines.push(['Mortality to date', p + '%']); if (mortalityAlert(p)) alerts.push(`Mortality ${p}% is above 5%`); }
  if (log) {
    if (flagOn('enable_temp_log', o.room, o.settings) && (log.temp_morning_c != null || log.temp_evening_c != null)) lines.push(['Temp AM / PM', `${log.temp_morning_c ?? '-'} / ${log.temp_evening_c ?? '-'} C`]);
    lines.push(['Mash', `${log.mash_kg} kg`]);
    if (flagOn('enable_green_feed', o.room, o.settings)) {
      const g = greenCheck({ enabled: true, ageDays: h.age_days, mashKg: log.mash_kg, greenKg: log.green_kg });
      lines.push(['Green feed', `${log.green_kg} kg (${Math.round(g.ratio * 100)}%)`]);
      const price = mashPricePerKg(o.feedBuys ?? []); if (price != null && log.green_kg > 0) lines.push(['Mash saved', kes(mashSaved(log.green_kg, price, o.settings?.green_replaces_mash_pct ?? 100))]);
      alerts.push(...g.warnings);
    }
    if (log.water_l != null) lines.push(['Water', `${log.water_l} L`]);
    if (log.litter_state) lines.push(['Litter', log.litter_state + (log.wet_litter_replaced ? ', wet litter replaced' : '')]);
    if (log.logged_by || log.logged_at) lines.push(['Logged by', [who(log.logged_by), at(log.logged_at || log.device_time)].filter(Boolean).join(' ')]);
  } else lines.push(['Daily log', 'not recorded']);
  if (flagOn('enable_biosecurity_signoff', o.room, o.settings)) lines.push(['Biosecurity', o.check?.biosecurity_signed ? ['signed', who(o.check.logged_by), at(o.check.logged_at || o.check.device_time)].filter(Boolean).join(' ') : 'not signed']);
  return { title: `${o.farm}, ${o.date}`, lines, alerts };
}

export async function dailyReport(from: string, to: string, house: string): Promise<Table> {
  const between = (c: string) => (q: any) => q.gte(c, from).lte(c, to);
  const [status, rooms, sets, logs, checks, mort, batches, buys] = await Promise.all([every('house_status'), every('rooms'), every('farm_settings'), every('daily_logs', between('log_date')), every('daily_checks', between('log_date')), every('mortality'), every('batches'), every('feed_ledger', q => q.eq('entry_type', 'purchase'))]);
  let people: Record<string, string> = {};
  try { const r = await client().rpc('poultry_people', { p_farm: farm().id }); if (!r.error) people = Object.fromEntries((r.data as Row[]).map(p => [p.user_id, p.email])); } catch { /* owner view only */ }
  const set = sets[0] ?? null, roomOf = (h: Row) => rooms.find(r => r.id === h.room_id) ?? null, scope = status.filter(h => !house || h.id === house);
  const any = (f: (h: Row) => boolean) => scope.some(f);
  const cols = { size: any(h => density(1, h.length_m, h.width_m) != null), temp: any(h => flagOn('enable_temp_log', roomOf(h), set)), green: any(h => flagOn('enable_green_feed', roomOf(h), set)), bio: any(h => flagOn('enable_biosecurity_signoff', roomOf(h), set)) };
  const price = mashPricePerKg(buys), head = ['Date', 'Section', 'Batch', 'Bird type', ...(cols.size ? ['Density now (birds/m2)'] : []), 'Mortality to date %', 'Mortality over 5%', ...(cols.temp ? ['Temp AM C', 'Temp PM C'] : []), 'Mash kg', ...(cols.green ? ['Green kg', 'Green %', 'Mash saved KES'] : []), 'Water L', 'Litter', 'Wet litter replaced', ...(cols.bio ? ['Biosecurity signed'] : []), 'Logged by', 'Logged at'];
  const body: (string | number)[][] = [];
  for (const l of logs.filter(x => !house || x.house_id === house).sort((a, b) => a.log_date.localeCompare(b.log_date))) {
    const h = status.find(x => x.id === l.house_id); if (!h) continue;
    const b = batches.find(x => x.id === l.batch_id || x.id === h.batch_id), room = roomOf(h), lost = b ? sum(mort.filter(m => m.batch_id === b.id && m.log_date <= l.log_date), m => m.deaths + m.culls) : 0, pct = b ? cumMortalityPct(b.birds_placed, lost) : 0;
    const d = density(h.live_birds, h.length_m, h.width_m), g = greenCheck({ enabled: flagOn('enable_green_feed', room, set), ageDays: h.age_days, mashKg: l.mash_kg, greenKg: l.green_kg }), chk = checks.find(c => c.house_id === l.house_id && c.log_date === l.log_date && c.biosecurity_signed);
    body.push([l.log_date, h.name, b?.name || '', h.bird_type, ...(cols.size ? [d ? d.perM2 : ''] : []), pct, mortalityAlert(pct) ? 'YES' : '', ...(cols.temp ? [l.temp_morning_c ?? '', l.temp_evening_c ?? ''] : []), l.mash_kg, ...(cols.green ? [flagOn('enable_green_feed', room, set) ? l.green_kg : '', flagOn('enable_green_feed', room, set) ? Math.round(g.ratio * 100) : '', flagOn('enable_green_feed', room, set) && price != null ? mashSaved(l.green_kg, price, set?.green_replaces_mash_pct ?? 100) : ''] : []), l.water_l ?? '', l.litter_state ?? '', l.wet_litter_replaced ? 'yes' : '', ...(cols.bio ? [flagOn('enable_biosecurity_signoff', room, set) ? (chk ? 'yes' : 'no') : ''] : []), people[l.logged_by] || (l.logged_by ? String(l.logged_by).slice(0, 6) : ''), l.logged_at || l.device_time || '']);
  }
  return { head, body };
}
export async function batchReport(): Promise<Table> {
  const batches = await every('batches'), body: (string | number)[][] = [];
  for (const b of batches.sort((a, c) => a.placed_on.localeCompare(c.placed_on))) {
    const e = await batchSummary(b), closed = b.status === 'closed';
    body.push([b.name, b.bird_type, b.placed_on, b.status, b.birds_placed, e.birdsSold, closed ? Number(b.final_mortality_pct) : e.mortalityPct, Math.round(e.birdRevenue), Math.round(e.eggRevenue), Math.round(e.chick), Math.round(e.feedCost), Math.round(e.other), Math.round(e.dressOut), closed ? Number(b.final_profit_kes) : e.profit, (closed ? b.final_fcr : e.fcr?.value) ?? '', e.fcr?.unit ?? '']);
  }
  return { head: ['Batch', 'Type', 'Placed', 'Status', 'Birds placed', 'Birds sold', 'Mortality %', 'Bird sales KES', 'Egg sales est KES', 'Chicks KES', 'Feed KES', 'Other expenses KES', 'Dressing KES', 'Profit KES', 'FCR', 'FCR unit'], body };
}
