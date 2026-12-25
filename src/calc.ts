export type Row = Record<string, any>;
export const day = (n = 0) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((t, r) => t + Number(f(r)), 0);
export const weeksOf = (age: number) => Math.floor(age / 7);
export const isLaying = (age: number) => age >= 133;
export const stageOf = (age: number) => { const w = weeksOf(age); return w <= 8 ? 'Chick brooder' : w <= 18 ? 'Pullet grower' : 'Laying flock'; };
export const feedTypeOf = (age: number) => { const w = weeksOf(age); return w <= 8 ? 'chick_mash' : w <= 18 ? 'growers_mash' : 'layers_mash'; };
export const feedRange = (age: number): [number, number] => { const w = weeksOf(age); return w <= 8 ? [15, 50] : w <= 18 ? [55, 85] : [115, 125]; };
export const eggsOf = (r: Row) => r.full_trays * 30 + (r.loose_eggs || 0);
export const layRate = (houses: Row[], eggs: Row[]) => {
  const laying = houses.filter(h => isLaying(h.age_days)), hens = sum(laying, h => h.live_birds);
  return hens ? Math.round(100 * sum(eggs.filter(e => laying.some(h => h.id === e.house_id)), eggsOf) / hens) : null;
};
export type Alert = { kind: 'red' | 'amber'; text: string };
export function alerts(o: { houses: Row[]; eggs: Row[]; receipts: Row[]; issues: Row[]; vaccinations: Row[]; boss: boolean }): Alert[] {
  const out: Alert[] = [];
  for (const v of o.vaccinations) {
    if (!v.done_on || !v.withdrawal_days) continue;
    const until = new Date(Date.parse(v.done_on) + v.withdrawal_days * 864e5).toISOString().slice(0, 10), h = o.houses.find(x => x.id === v.house_id);
    if (h && until >= day()) out.push({ kind: 'red', text: `Do not sell eggs from ${h.name} until after ${until} (${v.vaccine})` });
  }
  for (const h of o.houses) {
    const c = sum(o.eggs.filter(r => r.house_id === h.id), r => r.full_trays), s = o.receipts.filter(r => r.house_id === h.id);
    if (o.boss && s.length && sum(s, r => r.trays_received) !== c) out.push({ kind: 'red', text: `${h.name}: collected ${c} trays, store received ${sum(s, r => r.trays_received)}` });
    const g = h.live_birds ? sum(o.issues.filter(r => r.house_id === h.id), r => r.bags) * 50000 / h.live_birds : 0, [lo, hi] = feedRange(h.age_days);
    if (g > hi) out.push({ kind: 'red', text: `${h.name}: feed over-issue, ${Math.round(g)} g per bird` });
    else if (g && g < lo) out.push({ kind: 'amber', text: `${h.name}: feed below target so far, ${Math.round(g)} g per bird` });
  }
  return out;
}
export const kes = (n: number) => 'KES ' + Math.round(n).toLocaleString('en-US');

// ---------- sections, density, flags ----------
export type BirdType = 'layers' | 'sasso' | 'kienyeji' | 'broiler';
export const BIRD_TYPES: BirdType[] = ['layers', 'sasso', 'kienyeji', 'broiler'];
export const areaM2 = (l?: number | null, w?: number | null) => (l != null && w != null && l > 0 && w > 0 ? Math.round(l * w * 100) / 100 : null);
export type Density = { area: number; perM2: number; status: 'safe' | 'tight' | 'over' };
// Safe up to 4 birds/m2, Tight above 4 up to 6, Overcrowded above 6. No size means no density.
export const density = (live: number, l?: number | null, w?: number | null): Density | null => {
  const area = areaM2(l, w); if (area == null) return null;
  const perM2 = Math.round(live / area * 100) / 100;
  return { area, perM2, status: perM2 <= 4 ? 'safe' : perM2 <= 6 ? 'tight' : 'over' };
};
export const DENSITY_LABEL = { safe: 'Safe', tight: 'Tight', over: 'Overcrowded' } as const;
export const FLAGS = ['enable_temp_log', 'enable_green_feed', 'enable_biosecurity_signoff', 'enable_rotation_milestones'] as const;
export type FlagName = typeof FLAGS[number];
// A room setting wins. When the room says nothing (null) the farm setting applies. No setting means off.
export const flagOn = (name: FlagName, room?: Row | null, settings?: Row | null) => ((room?.[name] ?? settings?.[name] ?? false) === true);

// ---------- green feed ----------
export const greenCheck = (o: { enabled: boolean; ageDays: number; mashKg: number; greenKg: number }) => {
  if (!o.enabled) return { ratio: 0, warnings: [] as string[] };
  const total = o.mashKg + o.greenKg, ratio = total > 0 ? o.greenKg / total : 0, warnings: string[] = [];
  if (weeksOf(o.ageDays) < 4 && o.greenKg > 0) warnings.push('Do not give green feed to chicks under 4 weeks.');
  if (ratio > 0.3) warnings.push(`Green feed is ${Math.round(ratio * 100)}% of the ration. Keep it at 30% or less.`);
  return { ratio: Math.round(ratio * 1000) / 1000, warnings };
};
export const mashPricePerKg = (buys: Row[]) => { const p = buys.filter(b => (b.entry_type ?? 'purchase') === 'purchase' && b.cost_kes != null && b.bags > 0), kg = sum(p, b => b.bags) * 50; return kg ? sum(p, b => b.cost_kes) / kg : null; };
export const mashSaved = (greenKg: number, pricePerKg: number | null, replacesPct = 100) => (pricePerKg == null ? 0 : Math.round(greenKg * pricePerKg * replacesPct) / 100);

// ---------- mortality ----------
export const cumMortalityPct = (placed: number, lost: number) => (placed > 0 ? Math.round(1000 * lost / placed) / 10 : 0);
export const mortalityAlert = (pct: number) => pct > 5;
export const highDailyDeaths = (deathsToday: number, live: number) => deathsToday > live * 0.001;

// ---------- batch economics ----------
export const feedCostOf = (issues: Row[], buys: Row[]) => {
  let cost = 0, missing = false;
  for (const ft of new Set(issues.map(i => i.feed_type))) {
    const p = buys.filter(b => b.feed_type === ft && b.cost_kes != null && b.bags > 0);
    if (!p.length) missing = true; else cost += sum(issues.filter(i => i.feed_type === ft), i => i.bags) * sum(p, b => b.cost_kes) / sum(p, b => b.bags);
  }
  return { cost, missing };
};
export function batchEconomics(o: { batch: Row; offtake: Row[]; expenses: Row[]; feedIssues: Row[]; feedBuys: Row[]; eggs: Row[]; eggSales: Row[]; lost: number }) {
  const b = o.batch, birdRevenue = sum(o.offtake, r => r.amount_kes), dressOut = sum(o.offtake, r => r.dress_out_cost_kes || 0);
  const other = sum(o.expenses, r => r.amount_kes), { cost: feedCost, missing } = feedCostOf(o.feedIssues, o.feedBuys), feedKg = 50 * sum(o.feedIssues, r => r.bags);
  const trays = sum(o.eggs, r => r.full_trays), sold = o.eggSales.filter(s => s.status === 'valid'), soldTrays = sum(sold, s => s.trays);
  const eggRevenue = trays && soldTrays ? trays * sum(sold, s => s.total_kes) / soldTrays : 0;   // estimate: egg sales are not tied to a batch
  const meatKg = sum(o.offtake.filter(r => r.avg_weight_kg), r => r.birds * r.avg_weight_kg);
  const fcr = feedKg <= 0 ? null : meatKg > 0 ? { value: Math.round(feedKg / meatKg * 100) / 100, unit: 'kg feed per kg bird' } : trays > 0 ? { value: Math.round(feedKg / trays * 100) / 100, unit: 'kg feed per tray' } : null;
  const chick = Number(b.chick_cost_kes || 0), profit = birdRevenue + eggRevenue - chick - feedCost - other - dressOut;
  return { birdRevenue, eggRevenue, chick, feedCost, feedKg, other, dressOut, profit: Math.round(profit), fcr, mortalityPct: cumMortalityPct(b.birds_placed, o.lost), feedCostMissing: missing, birdsSold: sum(o.offtake, r => r.birds) };
}

// ---------- rest and incubation milestones ----------
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const diffDays = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);
export function restWindow(room: Row | null | undefined, settings: Row | null | undefined, today = day()) {
  if (!room?.rest_started_on || !flagOn('enable_rotation_milestones', room, settings)) return null;
  const ends = addDays(room.rest_started_on, (room.rest_weeks ?? 4) * 7), left = diffDays(ends, today);
  return { endsOn: ends, daysLeft: Math.max(0, left), ready: left <= 0 };
}
export const INCUBATION: [number, string][] = [[7, 'Candle the eggs'], [14, 'Candle the eggs again'], [18, 'Lockdown: stop turning, keep the room quiet'], [21, 'Hatch day']];
export function incubation(startedOn: string | null | undefined, room?: Row | null, settings?: Row | null, today = day()) {
  if (!startedOn || !flagOn('enable_rotation_milestones', room, settings)) return null;
  const d = diffDays(today, startedOn), next = INCUBATION.find(m => m[0] >= d);
  return { day: d, next: next ? { day: next[0], name: next[1], inDays: next[0] - d } : null };
}
