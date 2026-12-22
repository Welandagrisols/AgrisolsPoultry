import React from 'react';
import { render } from '@testing-library/react-native';
jest.mock('expo-linear-gradient', () => ({ LinearGradient: ({ children }: any) => require('react').createElement(require('react-native').View, null, children) }));
jest.mock('expo-crypto', () => ({ randomUUID: () => require('crypto').randomUUID() }));
import Home from '../src/screens/Home';
import { hydrate, setFarm } from '../src/store';

test('home shows the four big buttons and the brand footer', async () => {
  await hydrate(); setFarm({ id: 'f', name: 'Layers', role: 'owner' });
  const { getByText, getAllByText } = await render(<Home navigation={{ navigate: jest.fn() }} />);
  for (const t of ['Collect Eggs', 'Issue Feed', 'Deaths / Culls', 'POS & Print', "Today's trays"]) expect(getByText(t)).toBeTruthy();
  expect(getAllByText('Powered by Agrisols Systems')).toHaveLength(1);
});
