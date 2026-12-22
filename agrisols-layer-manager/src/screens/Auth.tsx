import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { client } from '../client';
import { Row } from '../calc';
import { setFarm, setUser, signOut, get } from '../store';
import { Banner, Btn, Input, Page, T } from '../ui';

export function Login() {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); setErr('');
    try { const { data, error } = await client().auth.signInWithPassword({ email: email.trim(), password }); if (error) setErr(error.message); else setUser(data.user.id); }
    catch (e: any) { setErr('No internet connection. ' + (e?.message || '')); }
    setBusy(false);
  };
  return (
    <Page>
      <T bold size={20}>Sign in</T>
      <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      <Input label="Password" value={password} onChangeText={setPassword} secureTextEntry />
      {err ? <Banner kind="red" text={err} /> : null}
      <Btn label={busy ? 'Signing in…' : 'Sign in'} onPress={go} disabled={busy} />
      <T muted size={12}>Powered by Agrisols Systems</T>
    </Page>
  );
}
export function FarmPicker() {
  const [farms, setFarms] = useState<Row[] | null>(null), [err, setErr] = useState('');
  useEffect(() => { client().from('farms').select('id,name').order('name').then(r => r.error ? setErr(r.error.message) : setFarms(r.data || []), e => setErr(String(e?.message || e))); }, []);
  const pick = async (f: Row) => { const r = await client().rpc('get_farm_role', { p_farm_id: f.id }); setFarm({ id: f.id, name: f.name, role: (r.data as string) || 'none' }); };
  return (
    <Page>
      <T bold size={20}>Choose the layer farm</T>
      {err ? <Banner kind="red" text={err} /> : null}
      {farms?.length === 0 ? <T muted>No farm yet. Add it in Farm Diary first.</T> : null}
      {(farms || []).map(f => <Btn key={f.id} label={f.name} kind="soft" onPress={() => pick(f)} />)}
      <View style={{ height: 8 }} />
      <Btn label="Sign out" kind="dark" onPress={() => (get().queue.length ? setErr('Send the unsent records before signing out.') : signOut())} />
    </Page>
  );
}
