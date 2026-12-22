import React, { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { checkPin, hasPin } from './pin';
import { get, signOut, useStore } from './store';
import { AppHeader, Btn, Input, Page, T } from './ui';

export function PinGate({ children }: { children: React.ReactNode }) {
  const st = useStore(), [locked, setLocked] = useState<boolean | null>(null), [pin, setPin] = useState(''), [msg, setMsg] = useState(''), away = useRef(0);
  useEffect(() => { hasPin().then(h => setLocked(h)); const sub = AppState.addEventListener('change', async a => { if (a !== 'active') away.current = Date.now(); else if (away.current && Date.now() - away.current > 120000 && (await hasPin())) setLocked(true); }); return () => sub.remove(); }, []);
  if (locked === null && st.ready) return null;
  if (!locked || !st.user) return <>{children}</>;
  return (
    <>
      <AppHeader title="Layer Manager" sub="Locked" />
      <Page>
        <Input label="Enter PIN" value={pin} onChangeText={setPin} secureTextEntry keyboardType="number-pad" maxLength={4} />
        {msg ? <T>{msg}</T> : null}
        <Btn label="Unlock" onPress={async () => { if (await checkPin(pin)) { setPin(''); setMsg(''); setLocked(false); } else setMsg('Wrong PIN'); }} />
        <Btn kind="soft" label="Forgot PIN: sign out" onPress={() => (get().queue.length ? setMsg('Send the unsent records before signing out.') : signOut().then(() => setLocked(false)))} />
      </Page>
    </>
  );
}
