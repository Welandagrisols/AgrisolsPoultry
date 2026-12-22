import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { client } from '../client';
import { Row, day, feedTypeOf, sum } from '../calc';
import { FORMS, VACCINES, Field } from '../forms';
import { add, refresh, rows, sync, useStore } from '../store';
import { Btn, Card, Chip, Input, Page, T } from '../ui';

const NOT_WHOLE = ['bags', 'unit_price_kes', 'amount_kes', 'cost_kes', 'average_weight_g', 'uniformity_pct', 'target_weight_g'];
const label = (s: string) => s.replace(/_/g, ' ');

export default function FormScreen({ route, navigation }: any) {
  const key: string = route.params.key, def = FORMS[key], st = useStore(), farm = st.farm!;
  const houses = rows('house_status');
  const [v, setV] = useState<Record<string, string>>(() => {
    const o: Record<string, string> = {};
    for (const f of def.fields) {
      if (f.d !== undefined) o[f.n] = String(f.d);
      else if (f.t === 'house' && houses[0]) o[f.n] = houses[0].id;
      else if (f.t === 'farmhouse') o[f.n] = '';
      else if (Array.isArray(f.t)) o[f.n] = f.t[0];
      else if (f.t === 'date') o[f.n] = day();
    }
    return o;
  });
  const [more, setMore] = useState(false), [busy, setBusy] = useState(false), [photo, setPhoto] = useState<string | null>(null);
  const set = (n: string, x: string) => setV(p => ({ ...p, [n]: x }));
  const main = def.fields.find(f => f.t === 'number')!;
  const shown = def.fields.filter(f => !f.opt || more);

  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return Alert.alert('Camera permission is needed for the photo.');
    const r = await ImagePicker.launchCameraAsync({ quality: 0.5 });
    if (r.canceled) return;
    const m = await ImageManipulator.manipulateAsync(r.assets[0].uri, [{ resize: { width: 800 } }], { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG, base64: true });
    setPhoto('data:image/jpeg;base64,' + m.base64);
  };

  const submit = async () => {
    const row: Row = {};
    for (const f of def.fields) {
      const val = (v[f.n] ?? '').trim();
      if (val === '' && !f.opt) return Alert.alert('Enter: ' + f.l);
      if (val === '') continue;
      if (f.t === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(val)) return Alert.alert('Use the date format YYYY-MM-DD');
      row[f.n] = f.t === 'number' ? Number(val) : val;
      if (f.t === 'number' && (!(row[f.n] >= 0) || (!NOT_WHOLE.includes(f.n) && !Number.isInteger(row[f.n])))) return Alert.alert(NOT_WHOLE.includes(f.n) ? 'Enter a number' : 'Use whole numbers', f.l);
    }
    if (row.loose_eggs > 29) return Alert.alert('30 loose eggs make a tray. Add it to full trays.');
    if ((key === 'sell' && !row.trays) || (key === 'feed' && !row.bags)) return Alert.alert('Enter more than zero');
    if (key === 'sell' && row.payment_method === 'credit' && !row.buyer_name) return Alert.alert('A credit sale needs the buyer name');
    const house = houses.find(h => h.id === row.house_id);
    setBusy(true);
    try {
      if (key === 'house') {
        const r = await client().from('poultry_houses').insert({ ...row, farm_id: farm.id, device_id: st.device }).select().single();
        if (r.error) throw r.error;
        const at = (n: number) => new Date(Date.parse(row.placement_date) + (n - row.placement_age_days) * 864e5).toISOString().slice(0, 10);
        const vac = await client().from('poultry_vaccinations').insert(VACCINES.map(([n, vaccine]) => ({ farm_id: farm.id, house_id: r.data.id, vaccine, due_date: at(n), ...(n < row.placement_age_days ? { done_on: row.placement_date, route: 'hatchery' } : {}) })));
        if (vac.error) Alert.alert('House saved, vaccine list failed', vac.error.message);
        await refresh(); return navigation.goBack();
      }
      if (key === 'sell') Object.assign(row, { sale_date: day(), receipt_no: st.device.slice(0, 4) + '-' + Date.now().toString(36) });
      else if (key === 'buy' || key === 'fcount') Object.assign(row, { entry_date: day(), entry_type: key === 'buy' ? 'purchase' : 'count' });
      else if (key === 'ecount') row.count_date = day();
      else if (key === 'expense' || key === 'birds' || key === 'pay') row[key === 'expense' ? 'expense_date' : key === 'birds' ? 'sale_date' : 'paid_date'] = day();
      else if (key !== 'treat') row.log_date = day();
      if (key === 'feed' && house) row.feed_type = feedTypeOf(house.age_days);
      if (key === 'death' && house) {
        const today = sum(rows('mortality').filter(r => r.house_id === house.id && r.log_date === day()), r => r.deaths) + row.deaths;
        if (today > house.live_birds * 0.001 && !photo) { setBusy(false); return Alert.alert('Deaths today are above 0.1% of this house', 'Add a photo before saving.'); }
      }
      const saved = add(def.table, row);
      if (key === 'death' && photo) add('photos', { mortality_id: saved.id, image: photo });
      sync();
      if (key === 'sell') navigation.replace('Receipt', { row: saved }); else navigation.goBack();
    } catch (e: any) { setBusy(false); Alert.alert('Could not save', e.message); }
  };

  const pick = (f: Field) => {
    const opts: [string, string][] = f.t === 'house' || f.t === 'farmhouse' ? [...(f.t === 'farmhouse' ? [['', 'Whole farm'] as [string, string]] : []), ...houses.map(h => [h.id, h.name] as [string, string])] : (f.t as string[]).map(o => [o, label(o)]);
    return <View key={f.n} style={{ gap: 6 }}><T muted size={13}>{f.l}</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{opts.map(([id, name]) => <Chip key={id} label={name} on={v[f.n] === id} onPress={() => set(f.n, id)} />)}</View></View>;
  };
  return (
    <Page>
      {shown.map(f => Array.isArray(f.t) || f.t === 'house' || f.t === 'farmhouse' ? pick(f) : (
        <Input key={f.n} label={f.l} big={f === main && !!def.chips} value={v[f.n] ?? ''} onChangeText={x => set(f.n, x)} keyboardType={f.t === 'number' ? (f.dec ? 'decimal-pad' : 'number-pad') : 'default'} autoCapitalize={f.t === 'text' ? 'words' : 'none'} />
      ))}
      {def.chips ? <View style={{ flexDirection: 'row', gap: 8 }}>{def.chips.map(c => <View key={c} style={{ flex: 1 }}><Btn kind="soft" label={'+' + c} onPress={() => set(main.n, String((Number(v[main.n]) || 0) + c))} /></View>)}</View> : null}
      {key === 'death' ? <Card style={{ gap: 8 }}><T muted size={13}>Photo (needed when deaths are high)</T><Btn kind="soft" label={photo ? 'Photo added. Retake' : 'Take photo'} onPress={takePhoto} /></Card> : null}
      {def.fields.some(f => f.opt) && !more ? <Btn kind="soft" label="+ Add breakdown / another item" onPress={() => setMore(true)} /> : null}
      <Btn label={busy ? 'Saving…' : 'Save'} onPress={submit} disabled={busy} style={{ minHeight: 58 }} />
      <T muted size={12}>Saved on the phone first. It sends when the network is back.</T>
    </Page>
  );
}
