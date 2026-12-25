import React, { useState } from 'react';
import { Alert, Switch, View } from 'react-native';
import { C } from '../theme';
import { Row, day, flagOn } from '../calc';
import { canDo } from '../forms';
import { add, roomOf, rows, settings, sync, useStore } from '../store';
import { reminders } from '../schedules';
import { Banner, Btn, Card, Chip, Input, Page, PromptModal, T } from '../ui';

export function Health({ navigation }: any) {
  const role = useStore().farm!.role, [asking, setAsking] = useState<Row | null>(null);
  const secs = rows('house_status'), names = Object.fromEntries(secs.map(h => [h.id, h.name])), batchNames = Object.fromEntries(rows('batches').map(b => [b.id, b.name])), whereIs = (v: Row) => secs.find(h => h.batch_id && h.batch_id === v.batch_id)?.name || names[v.house_id];
  const list = rows('vaccinations').sort((a, b) => Number(!!a.done_on) - Number(!!b.done_on) || a.due_date.localeCompare(b.due_date));
  const tag = (v: Row): [string, 'red' | 'amber' | null] => v.done_on ? ['Done ' + v.done_on, null] : v.due_date < day() ? ['Overdue, was due ' + v.due_date, 'red'] : v.due_date <= day(7) ? ['Due soon, ' + v.due_date, 'amber'] : ['Due ' + v.due_date, null];
  return (
    <Page>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Btn label="Daily check" onPress={() => navigation.navigate('DailyCheck')} /></View>
        <View style={{ flex: 1 }}><Btn label="Weigh birds" onPress={() => navigation.navigate('Form', { key: 'weigh' })} /></View>
      </View>
      {canDo(role) ? <Btn kind="soft" label="Add treatment or vaccine" onPress={() => navigation.navigate('Form', { key: 'treat' })} /> : null}
      <Banner kind="amber" text="Starting schedule only. Confirm it with your vet and chick supplier." />
      {list.map(v => {
        const [t, k] = tag(v);
        return (
          <Card key={v.id} style={{ gap: 6, backgroundColor: k === 'red' ? C.redBg : k === 'amber' ? C.amberBg : '#fff' }}>
            <T bold>{v.vaccine} · {batchNames[v.batch_id] ? batchNames[v.batch_id] + ', ' : ''}{whereIs(v)}</T>{reminders(v).map(r => <T key={r} size={13} style={{ color: C.amber }}>{r}</T>)}<T muted size={13}>{t}{v.lot_number ? ' · lot ' + v.lot_number : ''}</T>
            {v.done_on ? null : <Btn label="Mark done" onPress={() => setAsking(v)} />}
          </Card>
        );
      })}
      <PromptModal visible={!!asking} title="Lot number" onCancel={() => setAsking(null)} onDone={lot => { add('vaccinations', { id: asking!.id, done_on: day(), lot_number: lot }, 'update'); sync(); setAsking(null); }} />
    </Page>
  );
}
const CHECKS = ['Drinkers flushed', 'Footbath refilled', 'Litter in good condition', 'Ventilation / heat checked'];
export function DailyCheck({ navigation }: any) {
  const houses = rows('house_status'), [house, setHouse] = useState(houses[0]?.id || ''), [signed, setSigned] = useState(false), [ok, setOk] = useState(CHECKS.map(() => true)), [hours, setHours] = useState(''), [note, setNote] = useState('');
  const save = () => {
    const h = hours.trim() === '' ? null : Number(hours);
    if (!house) return Alert.alert('Add a house first');
    if (h != null && !(h >= 0 && h <= 24)) return Alert.alert('Lighting hours must be 0 to 24');
    const bad = CHECKS.filter((_, i) => !ok[i]);
    const bio = flagOn('enable_biosecurity_signoff', roomOf(houses.find(h => h.id === house)), settings());
    if (bio && !signed) return Alert.alert('Sign off the biosecurity steps first');
    add('daily_checks', { biosecurity_signed: bio && signed, house_id: house, log_date: day(), all_normal: !bad.length, lighting_hours: h, notes: [bad.length ? 'Not done: ' + bad.join(', ') : '', note.trim()].filter(Boolean).join('. ') });
    sync(); navigation.goBack();
  };
  return (
    <Page>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{houses.map(h => <Chip key={h.id} label={h.name} on={house === h.id} onPress={() => setHouse(h.id)} />)}</View>
      {CHECKS.map((c, i) => <Card key={c} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T>{c}</T><Switch value={ok[i]} trackColor={{ true: C.teal }} onValueChange={x => setOk(o => o.map((y, j) => (j === i ? x : y)))} /></Card>)}
      {flagOn('enable_biosecurity_signoff', roomOf(houses.find(h => h.id === house)), settings()) ? <Card style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T bold>I did these biosecurity steps (sign-off)</T><Switch value={signed} trackColor={{ true: C.teal }} onValueChange={setSigned} /></Card> : null}
      <Input label="Lighting hours today" value={hours} onChangeText={setHours} keyboardType="decimal-pad" />
      <Input label="Note (beak trimming, spraying, transfer)" value={note} onChangeText={setNote} />
      <Btn label="Save" onPress={save} />
    </Page>
  );
}
