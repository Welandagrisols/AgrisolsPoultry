import { density, flagOn, greenCheck, mashSaved, mashPricePerKg, cumMortalityPct, mortalityAlert, batchEconomics, restWindow, incubation } from '../src/calc';
import { scheduleFor, reminders } from '../src/schedules';
import { migrate } from '../src/store';

describe('density', () => {
  test('unsized sections have no density, so no alerts', () => { expect(density(500, null, null)).toBeNull(); expect(density(500, 10, undefined)).toBeNull(); expect(density(500, 0, 10)).toBeNull(); });
  test('thresholds: safe up to 4, tight above 4 up to 6, overcrowded above 6', () => {
    const at = (perM2: number) => density(perM2 * 100, 10, 10)!.status;   // 100 m2
    expect(at(3)).toBe('safe'); expect(at(4)).toBe('safe'); expect(at(4.5)).toBe('tight'); expect(at(5)).toBe('tight'); expect(at(6)).toBe('tight'); expect(at(6.01)).toBe('over'); expect(at(9)).toBe('over');
    expect(density(450, 10, 10)).toEqual({ area: 100, perM2: 4.5, status: 'tight' });
  });
});
describe('feature flags', () => {
  const on = { enable_temp_log: true }, off = { enable_temp_log: false };
  test('room overrides the farm, null inherits, nothing means off', () => {
    expect(flagOn('enable_temp_log', null, null)).toBe(false);
    expect(flagOn('enable_temp_log', { enable_temp_log: null }, on)).toBe(true);
    expect(flagOn('enable_temp_log', { enable_temp_log: false }, on)).toBe(false);
    expect(flagOn('enable_temp_log', { enable_temp_log: true }, off)).toBe(true);
    expect(flagOn('enable_green_feed', null, on)).toBe(false);
  });
});
describe('green feed', () => {
  test('off means no checks', () => expect(greenCheck({ enabled: false, ageDays: 5, mashKg: 1, greenKg: 9 })).toEqual({ ratio: 0, warnings: [] }));
  test('not for chicks under 4 weeks', () => { expect(greenCheck({ enabled: true, ageDays: 27, mashKg: 9, greenKg: 1 }).warnings).toHaveLength(1); expect(greenCheck({ enabled: true, ageDays: 28, mashKg: 9, greenKg: 1 }).warnings).toHaveLength(0); expect(greenCheck({ enabled: true, ageDays: 10, mashKg: 9, greenKg: 0 }).warnings).toHaveLength(0); });
  test('cap at 30% of the ration', () => { expect(greenCheck({ enabled: true, ageDays: 60, mashKg: 7, greenKg: 3 }).warnings).toHaveLength(0); const r = greenCheck({ enabled: true, ageDays: 60, mashKg: 6.9, greenKg: 3.1 }); expect(r.warnings[0]).toMatch(/31%/); expect(r.ratio).toBe(0.31); });
  test('mash saved uses the average mash price', () => {
    const price = mashPricePerKg([{ entry_type: 'purchase', bags: 100, cost_kes: 300000 }, { entry_type: 'count', bags: 5 }]);
    expect(price).toBe(60); expect(mashSaved(10, price)).toBe(600); expect(mashSaved(10, price, 50)).toBe(300); expect(mashSaved(10, null)).toBe(0);
  });
});
describe('mortality', () => { test('alert only above 5%', () => { expect(cumMortalityPct(1000, 50)).toBe(5); expect(mortalityAlert(5)).toBe(false); expect(mortalityAlert(cumMortalityPct(1000, 51))).toBe(true); expect(cumMortalityPct(0, 3)).toBe(0); }); });
describe('batch economics', () => {
  const batch = { birds_placed: 100, chick_cost_kes: 5000 };
  test('broiler batch with weights', () => {
    const e = batchEconomics({ batch, lost: 4, offtake: [{ birds: 96, amount_kes: 48000, dress_out_cost_kes: 1000, avg_weight_kg: 2 }], expenses: [{ amount_kes: 3000 }], feedIssues: [{ feed_type: 'm', bags: 10 }], feedBuys: [{ feed_type: 'm', bags: 10, cost_kes: 30000 }], eggs: [], eggSales: [] });
    expect(e.profit).toBe(48000 - 5000 - 30000 - 3000 - 1000); expect(e.fcr).toEqual({ value: 2.6, unit: 'kg feed per kg bird' }); expect(e.mortalityPct).toBe(4); expect(e.feedCostMissing).toBe(false);
  });
  test('layer batch uses feed per tray and an average egg price', () => {
    const e = batchEconomics({ batch, lost: 0, offtake: [], expenses: [], feedIssues: [{ feed_type: 'm', bags: 2 }], feedBuys: [{ feed_type: 'm', bags: 10, cost_kes: 30000 }], eggs: [{ full_trays: 50 }], eggSales: [{ status: 'valid', trays: 40, total_kes: 14400 }, { status: 'void', trays: 99, total_kes: 1 }] });
    expect(e.eggRevenue).toBe(18000); expect(e.fcr).toEqual({ value: 2, unit: 'kg feed per tray' });
  });
  test('no feed cost on file is flagged', () => expect(batchEconomics({ batch, lost: 0, offtake: [], expenses: [], feedIssues: [{ feed_type: 'm', bags: 1 }], feedBuys: [], eggs: [], eggSales: [] }).feedCostMissing).toBe(true));
});
describe('rotation milestones', () => {
  const on = { enable_rotation_milestones: true };
  test('rest countdown needs the flag', () => {
    const room = { rest_started_on: '2026-12-01', rest_weeks: 4 };
    expect(restWindow(room, null, '2026-12-10')).toBeNull();
    expect(restWindow(room, on, '2026-12-10')).toEqual({ endsOn: '2026-12-29', daysLeft: 19, ready: false });
    expect(restWindow(room, on, '2026-12-30')!.ready).toBe(true);
    expect(restWindow({ ...room, enable_rotation_milestones: false }, on, '2026-12-10')).toBeNull();
  });
  test('21-day incubation', () => {
    expect(incubation('2026-12-01', null, null, '2026-12-05')).toBeNull();
    expect(incubation('2026-12-01', null, on, '2026-12-05')).toEqual({ day: 4, next: { day: 7, name: 'Candle the eggs', inDays: 3 } });
    expect(incubation('2026-12-01', null, on, '2026-12-19')!.next!.name).toMatch(/Lockdown|Hatch/);
    expect(incubation('2026-12-01', null, on, '2026-12-30')!.next).toBeNull();
  });
});
describe('health schedules', () => {
  test('by bird type', () => {
    const names = (t: any) => scheduleFor(t, 1, '2026-12-01').map(x => x.vaccine);
    expect(names('broiler')).toEqual(["Marek's", 'Newcastle + IB', 'Gumboro', 'Gumboro booster']);
    expect(names('kienyeji')).toContain('Deworming (8 to 10 weeks)'); expect(names('broiler').some(n => /Deworm/.test(n))).toBe(false); expect(names('layers')).toContain('Newcastle + IB before lay');
  });
  test('started pullets arriving at 14 days have day 1 and day 7 done', () => {
    const rows = scheduleFor('layers', 14, '2026-12-01'), by = (n: string) => rows.find(r => r.vaccine === n)!;
    expect(by("Marek's").done_on).toBe('2026-12-01'); expect(by('Newcastle + IB').route).toBe('hatchery'); expect(by('Gumboro').done_on).toBeUndefined(); expect(by('Gumboro').due_date).toBe('2026-12-01');
  });
  test('water reminders', () => {
    expect(reminders({ kind: 'vaccine', due_date: '2026-12-02' }, '2026-12-01')[0]).toMatch(/24 hours before and after/);
    expect(reminders({ kind: 'vaccine', due_date: '2026-12-01', done_on: '2026-12-01' }, '2026-12-02').join(' ')).toMatch(/multivitamins.*48 hours/);
    expect(reminders({ kind: 'vaccine', due_date: '2026-12-01', done_on: '2026-12-01' }, '2026-12-05')).toEqual([]);
    expect(reminders({ kind: 'deworm', due_date: '2026-12-02' }, '2026-12-01')).toEqual([]);
  });
});
describe('saved state from older builds', () => {
  test('gets safe defaults and drops broken queue items', () => {
    const m: any = migrate({ user: 'u', data: { house_status: [{ id: 'h' }] }, queue: [{ table: 'egg_logs', row: { id: 'a' }, farm: 'f' }, { table: 'x' }, null, { table: 'egg_logs', row: {}, farm: 'f' }] });
    expect(m.version).toBe(2); expect(m.data.rooms).toEqual([]); expect(m.data.batches).toEqual([]); expect(m.data.house_status).toHaveLength(1);
    expect(m.queue).toEqual([{ op: 'insert', table: 'egg_logs', row: { id: 'a' }, farm: 'f' }]);
    expect(migrate(null).queue).toEqual([]); expect((migrate('junk') as any).data.rooms).toEqual([]);
  });
});
