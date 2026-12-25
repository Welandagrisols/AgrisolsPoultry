import React, { useEffect, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { client, saveConfig, validCfg } from '../client';
import { C, F } from '../theme';
import { Row } from '../calc';
import { setFarm, setUser, signOut, get } from '../store';
import { Banner, Btn, Card, Input, Page, Stripe, T } from '../ui';

const Shell = ({ children }: { children: React.ReactNode }) => (
  <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: 14 }} keyboardShouldPersistTaps="handled">
      <View style={{ alignItems: 'center', gap: 6, marginBottom: 8 }}>
        <Image source={require('../../assets/logo.png')} style={{ width: 112, height: 112, borderRadius: 26 }} accessibilityLabel="Agrisols Systems" />
        <Text style={{ fontFamily: F.head, fontSize: 24, color: C.navy, marginTop: 8 }}>Layer Manager</Text>
        <Text style={{ fontFamily: F.body, fontSize: 14, color: C.muted }}>Smart farming, from soil to harvest</Text>
      </View>
      {children}
      <Text style={{ fontFamily: F.body, fontSize: 12, color: C.muted, textAlign: 'center', marginTop: 8 }}>Powered by Agrisols Systems</Text>
    </ScrollView>
    <Stripe />
  </KeyboardAvoidingView>
);
const nice = (m: string) => /invalid login/i.test(m) ? 'Wrong email or password.' : /network|fetch|failed to fetch/i.test(m) ? 'No internet connection. Check your data and try again.' : /not confirmed/i.test(m) ? 'Confirm your email first. Check your inbox.' : m;

export function Setup({ onDone }: { onDone: () => void }) {
  const [url, setUrl] = useState(''), [key, setKey] = useState(''), [err, setErr] = useState('');
  return (
    <Shell>
      <Card style={{ gap: 12 }}>
        <T bold>First-time setup</T>
        <T muted size={13}>Paste your Supabase project URL and anon key (Project Settings, API). Never the service_role key.</T>
        <Input label="Project URL" value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" />
        <Input label="Anon key" value={key} onChangeText={setKey} autoCapitalize="none" />
        {err ? <Banner kind="red" text={err} /> : null}
        <Btn label="Save" onPress={async () => { if (!validCfg({ url, key })) return setErr('Check the URL (https://…supabase.co) and the key.'); await saveConfig({ url, key }); onDone(); }} />
      </Card>
    </Shell>
  );
}

export function Login({ navigation }: any) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => {
    if (!email.trim() || !password) return setErr('Enter your email and password.');
    setBusy(true); setErr('');
    try { const { data, error } = await client().auth.signInWithPassword({ email: email.trim(), password }); if (error) setErr(nice(error.message)); else setUser(data.user.id); }
    catch (e: any) { setErr(nice(String(e?.message || e))); }
    setBusy(false);
  };
  return (
    <Shell>
      <Card style={{ gap: 12 }}>
        <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Input label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
        {err ? <Banner kind="red" text={err} /> : null}
        <Btn label={busy ? 'Signing in…' : 'Sign in'} onPress={go} disabled={busy} />
      </Card>
      <Btn kind="soft" label="Create account" onPress={() => navigation.navigate('Signup')} />
    </Shell>
  );
}

export function Signup({ navigation }: any) {
  const [email, setEmail] = useState(''), [p1, setP1] = useState(''), [p2, setP2] = useState(''), [msg, setMsg] = useState<{ kind: 'red' | 'amber'; text: string } | null>(null), [busy, setBusy] = useState(false);
  const go = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setMsg({ kind: 'red', text: 'Enter a valid email.' });
    if (p1.length < 8) return setMsg({ kind: 'red', text: 'Use a password of at least 8 characters.' });
    if (p1 !== p2) return setMsg({ kind: 'red', text: 'The two passwords do not match.' });
    setBusy(true); setMsg(null);
    try {
      const { data, error } = await client().auth.signUp({ email: email.trim(), password: p1 });
      if (error) setMsg({ kind: 'red', text: nice(error.message) });
      else if (data.session) setUser(data.user!.id);
      else setMsg({ kind: 'amber', text: 'Account created. Confirm your email if asked, then sign in. The farm owner must approve you before you can see the farm.' });
    } catch (e: any) { setMsg({ kind: 'red', text: nice(String(e?.message || e)) }); }
    setBusy(false);
  };
  return (
    <Shell>
      <Card style={{ gap: 12 }}>
        <T bold>Create account</T>
        <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        <Input label="Password (8 or more characters)" value={p1} onChangeText={setP1} secureTextEntry />
        <Input label="Repeat password" value={p2} onChangeText={setP2} secureTextEntry />
        {msg ? <Banner kind={msg.kind} text={msg.text} /> : null}
        <Btn label={busy ? 'Creating…' : 'Create account'} onPress={go} disabled={busy} />
      </Card>
      <Btn kind="soft" label="Back to sign in" onPress={() => navigation.goBack()} />
    </Shell>
  );
}

export function FarmPicker() {
  const [farms, setFarms] = useState<Row[] | null>(null), [err, setErr] = useState(''), [email, setEmail] = useState('');
  useEffect(() => {
    client().from('farms').select('id,name').order('name').then(r => r.error ? setErr(r.error.message) : setFarms(r.data || []), e => setErr(String(e?.message || e)));
    client().auth.getUser().then(r => setEmail(r.data.user?.email || ''), () => {});
  }, []);
  const pick = async (f: Row) => { const r = await client().rpc('get_farm_role', { p_farm_id: f.id }); setFarm({ id: f.id, name: f.name, role: (r.data as string) || 'none' }); };
  return (
    <Page>
      <T bold size={20}>Choose the layer farm</T>
      {err ? <Banner kind="red" text={err} /> : null}
      {farms?.length === 0 ? <Banner kind="amber" text={`Waiting for approval. Ask the farm owner to add ${email || 'your email'} under Staff in the app.`} /> : null}
      {(farms || []).map(f => <Btn key={f.id} label={f.name} kind="soft" onPress={() => pick(f)} />)}
      <View style={{ height: 8 }} />
      <Btn label="Sign out" kind="dark" onPress={() => (get().queue.length ? setErr('Send the unsent records before signing out.') : signOut())} />
    </Page>
  );
}
