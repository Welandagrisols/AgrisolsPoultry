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
