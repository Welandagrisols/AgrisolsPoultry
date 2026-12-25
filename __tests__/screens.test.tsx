import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
jest.mock('expo-crypto', () => ({ randomUUID: () => require('crypto').randomUUID() }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: ({ children }: any) => require('react').createElement(require('react-native').View, null, children) }));
jest.mock('../src/client', () => ({ client: () => ({ rpc: async () => ({ data: [], error: null }) }) }));
jest.mock('../src/photo', () => ({ takePhoto: async () => null }));
jest.mock('../src/share', () => ({ shareSlip: jest.fn(), shareCsv: jest.fn(), sharePdf: jest.fn() }));
import { hydrate } from '../src/store';
import DailyLog from '../src/screens/DailyLog';
import FormScreen from '../src/screens/Form';
import Home from '../src/screens/Home';
import { Batches, FarmSetup } from '../src/screens/Farm';
import { Slip } from '../src/screens/Slip';
import { Health } from '../src/screens/Health';

const sec = (o: any) => ({ id: 'a', farm_id: 'f', name: 'Section A', age_days: 40, live_birds: 450, room_id: 'r1', bird_type: 'broiler', length_m: 10, width_m: 5, batch_id: 'b1', batch_name: 'Broilers 1', birds_placed: 500, lost_total: 30, ...o });
const seed = async (flags: any, sections: any[]) => {
  await AsyncStorage.setItem('state', JSON.stringify({ user: 'u', farm: { id: 'f', name: 'Layers', role: 'owner' }, device: 'dev12345', queue: [], data: {
    house_status: sections, rooms: [{ id: 'r1', name: 'Room 1', enable_rotation_milestones: null, rest_started_on: null, rest_weeks: 4 }], farm_settings: flags ? [{ id: 's', ...flags }] : [],
    batches: [{ id: 'b1', name: 'Broilers 1', bird_type: 'broiler', status: 'open', placed_on: '2026-11-01', birds_placed: 500 }], vaccinations: [{ id: 'v', house_id: 'a', batch_id: 'b1', vaccine: 'Gumboro', kind: 'vaccine', due_date: '2099-01-01' }], daily_logs: [], feed_ledger: [] } }));
  await hydrate();
};
const nav = { navigate: jest.fn(), goBack: jest.fn(), replace: jest.fn() };

test('daily log: temperature step only when the flag is on', async () => {
  await seed({ enable_temp_log: true, enable_green_feed: true }, [sec({})]);
  let r = await render(<DailyLog navigation={nav} />);
  expect(r.getByText('Temperature')).toBeTruthy(); expect(r.getByText(/Step 1 of 4/)).toBeTruthy();
  r.unmount();
  await seed(null, [sec({})]);
  r = await render(<DailyLog navigation={nav} />);
  expect(r.queryByText('Temperature')).toBeNull(); expect(r.getByText(/Step 1 of 3/)).toBeTruthy(); expect(r.queryByText(/green feed/i)).toBeNull(); expect(r.getByText('Feed')).toBeTruthy();
});
test('green feed warnings: chicks under 4 weeks, and more than 30% of the ration', async () => {
  await seed({ enable_green_feed: true }, [sec({ age_days: 20 })]);
  const r = await render(<DailyLog navigation={nav} />);
  const [mash, green] = r.getAllByDisplayValue('');
  await fireEvent.changeText(mash, '9'); await fireEvent.changeText(green, '1');
  expect(await r.findByText('Do not give green feed to chicks under 4 weeks.')).toBeTruthy();
  r.unmount();
  await seed({ enable_green_feed: true }, [sec({ age_days: 70 })]);
  const q = await render(<DailyLog navigation={nav} />);
  const [m2, g2] = q.getAllByDisplayValue('');
  await fireEvent.changeText(m2, '6'); await fireEvent.changeText(g2, '4');
  expect((await q.findAllByText(/40% of the ration/)).length).toBeGreaterThan(0);
  expect(q.queryByText(/chicks under 4 weeks/)).toBeNull();
});
test('home shows density, batch and the mortality alert; unsized sections show no density', async () => {
  await seed(null, [sec({}), sec({ id: 'b', name: 'Section B', length_m: null, width_m: null, batch_id: null, batch_name: null, live_birds: 0, birds_placed: 0, lost_total: 0 })]);
  const r = await render(<Home navigation={nav} />);
  expect(r.getByText(/9 birds per m² · Overcrowded/)).toBeTruthy(); expect(r.getByText(/Broilers 1 · broiler/)).toBeTruthy(); expect(r.getByText(/6% of the batch has died/)).toBeTruthy(); expect(r.getByText('Empty')).toBeTruthy();
  expect(r.getAllByText(/birds per m²/)).toHaveLength(2);   // one alert and one card, none for the unsized section
});
const SEED_FORMS = [sec({}), sec({ id: 'b', name: 'Section B', batch_id: null, batch_name: null, live_birds: 0, birds_placed: 0, lost_total: 0 })];
test.each([['batch', 'Bird type'], ['transfer', 'To section'], ['offtake', 'Price per bird (KES)'], ['section', 'Room'], ['expense', 'Amount (KES)']])('form %s opens', async (key, text) => {
  await seed(null, SEED_FORMS);
  const r = await render(<FormScreen route={{ params: { key } }} navigation={nav} />);
  expect(r.getByText(text)).toBeTruthy();
});
const FLAGS_ON = { enable_rotation_milestones: true, enable_biosecurity_signoff: true };
test('farm setup lists the switches and rooms', async () => { await seed(FLAGS_ON, [sec({})]); const r = await render(<FarmSetup navigation={nav} />); expect(r.getByText('Whole farm')).toBeTruthy(); expect(r.getByText('Room 1')).toBeTruthy(); });
test('batches shows the open batch with close and rest', async () => { await seed(FLAGS_ON, [sec({})]); const r = await render(<Batches navigation={nav} />); expect(r.getByText(/Broilers 1/)).toBeTruthy(); expect(r.getByText('Close and rest')).toBeTruthy(); });
test('slip has print and shows the biosecurity line when the flag is on', async () => { await seed(FLAGS_ON, [sec({})]); const r = await render(<Slip />); expect(r.getByText('Print slip')).toBeTruthy(); expect(r.getByText(/Biosecurity/)).toBeTruthy(); });
test('slip hides the biosecurity line when the flag is off', async () => { await seed(null, [sec({})]); const r = await render(<Slip />); expect(r.queryByText(/Biosecurity/)).toBeNull(); });
test('health shows the batch and its section', async () => { await seed(FLAGS_ON, [sec({})]); const r = await render(<Health navigation={nav} />); expect(r.getByText(/Gumboro · Broilers 1, Section A/)).toBeTruthy(); });
