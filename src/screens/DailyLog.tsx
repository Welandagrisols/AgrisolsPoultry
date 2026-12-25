import React, { useState } from 'react';
import { Alert, Switch, View } from 'react-native';
import { C } from '../theme';
import { day, flagOn, greenCheck, highDailyDeaths, kes, mashPricePerKg, mashSaved } from '../calc';
import { takePhoto } from '../photo';
import { add, roomOf, rows, settings, sync, useStore } from '../store';
import { Banner, Btn, Card, Chip, Input, Page, T } from '../ui';

export default function DailyLog({ navigation }: any) {
  useStore();
  const sections = rows('house_status').filter(h => h.batch_id && h.live_birds > 0), set0 = settings();
  const [sid, setSid] = useState(sections[0]?.id || ''), [i, setI] = useState(0), [v, setV] = useState<Record<string, string>>({}), [litter, setLitter] = useState(''), [replaced, setReplaced] = useState(false), [cause, setCause] = useState('disease'), [photo, setPhoto] = useState<string | null>(null);
  const sec = sections.find(h => h.id === sid), room = roomOf(sec), s = (k: string) => v[k] ?? '', n = (k: string) => (s(k).trim() === '' ? null : Number(s(k)));
  const temp = flagOn('enable_temp_log', room, set0), green = flagOn('enable_green_feed', room, set0);
  const steps = [...(temp ? ['temp'] : []), 'feed', 'dead', 'water'], step = steps[i];
  if (!sec) return <Page><T muted>Place a batch in a section first (Record, then Place a batch).</T></Page>;
  const gc = greenCheck({ enabled: green, ageDays: sec.age_days, mashKg: n('mash') || 0, greenKg: n('green') || 0 });
  const price = mashPricePerKg(rows('feed_ledger')), saved = mashSaved(n('green') || 0, price, set0?.green_replaces_mash_pct ?? 100);
  const lost = (n('deaths') || 0) + (n('culls') || 0), needPhoto = highDailyDeaths(n('deaths') || 0, sec.live_birds);
  const bad = (k: string) => n(k) != null && !(n(k)! >= 0);

  const next = () => {
    if (step === 'temp' && (bad('tm') || bad('te') || (n('tm') ?? 0) > 60 || (n('te') ?? 0) > 60)) return Alert.alert('Check the temperatures (0 to 60 °C)');
    if (step === 'feed' && (bad('mash') || bad('green'))) return Alert.alert('Weights cannot be negative');
    if (step === 'dead') {
      if (bad('deaths') || bad('culls') || !Number.isInteger(n('deaths') ?? 0) || !Number.isInteger(n('culls') ?? 0)) return Alert.alert('Use whole numbers');
      if (lost > sec.live_birds) return Alert.alert(`Only ${sec.live_birds} birds are in ${sec.name}`);
      if (needPhoto && !photo) return Alert.alert('Deaths today are above 0.1% of this section', 'Add a photo to continue.');
    }
    if (i < steps.length - 1) return setI(i + 1);
    if (bad('water')) return Alert.alert('Water cannot be negative');
    if (litter === '') return Alert.alert('Choose the litter state');
    const log: any = { house_id: sec.id, log_date: day(), mash_kg: n('mash') || 0, green_kg: green ? n('green') || 0 : 0, litter_state: litter, wet_litter_replaced: litter !== 'dry' && replaced };
    if (temp) { if (n('tm') != null) log.temp_morning_c = n('tm'); if (n('te') != null) log.temp_evening_c = n('te'); }
    if (n('water') != null) log.water_l = n('water');
    add('daily_logs', log);
    if (lost > 0) { const m = add('mortality', { house_id: sec.id, log_date: day(), deaths: n('deaths') || 0, culls: n('culls') || 0, cause }); if (photo) add('photos', { mortality_id: m.id, image: photo }); }
    sync(); navigation.goBack();
  };
  const f = (k: string, label: string, dec = true) => <Input key={k} label={label} value={s(k)} onChangeText={x => setV(p => ({ ...p, [k]: x }))} keyboardType={dec ? 'decimal-pad' : 'number-pad'} />;
  return (
    <Page>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{sections.map(h => <Chip key={h.id} label={h.name} on={h.id === sid} onPress={() => { setSid(h.id); setI(0); }} />)}</View>
      <T muted size={13}>Step {i + 1} of {steps.length} · {sec.name}</T>
      {step === 'temp' ? <><T bold>Temperature</T>{f('tm', 'Morning (°C)')}{f('te', 'Evening (°C)')}</> : null}
      {step === 'feed' ? <><T bold>Feed</T>{f('mash', 'Mash given (kg)')}{green ? f('green', 'Chopped wilted green feed (kg, optional)') : null}
        {gc.warnings.map(w => <Banner key={w} kind="amber" text={w} />)}
        {green && (n('green') || 0) > 0 ? <T muted size={13}>Green is {Math.round(gc.ratio * 100)}% of the ration{price != null ? `. Mash saved: ${kes(saved)}` : '. Add a feed delivery cost to see the mash saved.'}</T> : null}</> : null}
      {step === 'dead' ? <><T bold>Deaths and culls</T>{f('deaths', 'Deaths', false)}{f('culls', 'Culls', false)}
        {lost > 0 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{['disease', 'chill_heat', 'prolapse', 'predator', 'cull', 'other'].map(c => <Chip key={c} label={c.replace('_', ' ')} on={cause === c} onPress={() => setCause(c)} />)}</View> : null}
        {needPhoto ? <Card style={{ gap: 8 }}><T muted size={13}>Deaths are above 0.1%. A photo is needed.</T><Btn kind="soft" label={photo ? 'Photo added. Retake' : 'Take photo'} onPress={async () => { const p = await takePhoto(); if (p) setPhoto(p); }} /></Card> : null}</> : null}
      {step === 'water' ? <><T bold>Water and litter</T>{f('water', 'Water used (litres)')}
        <View style={{ flexDirection: 'row', gap: 8 }}>{['dry', 'caked', 'damp'].map(x => <Chip key={x} label={x} on={litter === x} onPress={() => setLitter(x)} />)}</View>
        {litter && litter !== 'dry' ? <Card style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T>Wet litter replaced</T><Switch value={replaced} trackColor={{ true: C.teal }} onValueChange={setReplaced} /></Card> : null}</> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {i > 0 ? <View style={{ flex: 1 }}><Btn kind="soft" label="Back" onPress={() => setI(i - 1)} /></View> : null}
        <View style={{ flex: 2 }}><Btn label={i < steps.length - 1 ? 'Next' : 'Save daily log'} onPress={next} /></View>
      </View>
    </Page>
  );
}
