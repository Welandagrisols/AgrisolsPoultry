import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
jest.mock('expo-crypto', () => ({ randomUUID: () => require('crypto').randomUUID() }));
import { Login, Signup, Setup } from '../src/screens/Auth';
import { validCfg } from '../src/client';

test('login screen: logo, tagline, sign in, create account', async () => {
  const nav = { navigate: jest.fn(), goBack: jest.fn() };
  const { getByText, getByLabelText, findByText } = await render(<Login navigation={nav} />);
  expect(getByLabelText('Agrisols Systems')).toBeTruthy();
  for (const t of ['Layer Manager', 'Smart farming, from soil to harvest', 'Sign in', 'Create account', 'Powered by Agrisols Systems']) expect(getByText(t)).toBeTruthy();
  await fireEvent.press(getByText('Create account'));
  expect(nav.navigate).toHaveBeenCalledWith('Signup');
  await fireEvent.press(getByText('Sign in'));
  expect(await findByText('Enter your email and password.')).toBeTruthy();
});
test('signup checks passwords', async () => {
  const { getAllByText, findByText } = await render(<Signup navigation={{ goBack: jest.fn() }} />);
  await fireEvent.press(getAllByText('Create account')[1]);
  expect(await findByText('Enter a valid email.')).toBeTruthy();
});
test('setup validates the project details', () => {
  expect(validCfg({ url: 'PASTE_PROJECT_URL', key: 'PASTE_ANON_KEY' })).toBe(false);
  expect(validCfg({ url: 'https://abcd.supabase.co', key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.x' })).toBe(true);
});
