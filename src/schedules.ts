import { BirdType, Row, day } from './calc';

export type Item = { day: number; name: string; kind: 'vaccine' | 'deworm' };
const EARLY: Item[] = [{ day: 1, name: "Marek's", kind: 'vaccine' }, { day: 7, name: 'Newcastle + IB', kind: 'vaccine' }, { day: 14, name: 'Gumboro', kind: 'vaccine' }, { day: 21, name: 'Gumboro booster', kind: 'vaccine' }, { day: 28, name: 'Newcastle booster', kind: 'vaccine' }];
const DEWORM: Item = { day: 56, name: 'Deworming (8 to 10 weeks)', kind: 'deworm' };
// Starting templates only. The vet and the chick supplier have the final say.
export const SCHEDULES: Record<BirdType, Item[]> = {
  layers: [...EARLY, DEWORM, { day: 56, name: 'Fowl typhoid', kind: 'vaccine' }, { day: 112, name: 'Newcastle + IB before lay', kind: 'vaccine' }],
  sasso: [...EARLY, DEWORM],
  kienyeji: [...EARLY, DEWORM],
  broiler: EARLY.slice(0, 4),
};
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
// Rows to save when a batch is placed. Anything due before the birds arrived is marked as done at the hatchery.
export function scheduleFor(type: BirdType, ageOnArrival: number, placedOn: string) {
  return (SCHEDULES[type] || SCHEDULES.layers).map(it => ({ vaccine: it.name, kind: it.kind, due_date: addDays(placedOn, it.day - ageOnArrival), ...(it.day < ageOnArrival ? { done_on: placedOn, route: 'hatchery' } : {}) }));
}
export function reminders(v: Row, today = day()): string[] {
  if ((v.kind ?? 'vaccine') !== 'vaccine') return [];
  const out: string[] = [], daysTo = Math.round((Date.parse(v.due_date) - Date.parse(today)) / 864e5);
  if (!v.done_on && daysTo >= 0 && daysTo <= 1) out.push('No chlorine or water sanitiser in the drinking water for 24 hours before and after.');
  if (v.done_on) {
    const since = Math.round((Date.parse(today) - Date.parse(v.done_on)) / 864e5);
    if (since <= 1) out.push('Keep chlorine out of the water until 24 hours have passed.');
    if (since <= 2) out.push('Give multivitamins in the water for 48 hours after vaccination.');
  }
  return out;
}
