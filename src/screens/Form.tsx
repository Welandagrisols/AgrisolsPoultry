import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { client } from '../client';
import { Row, day, feedTypeOf, highDailyDeaths, restWindow, sum } from '../calc';
import { FORMS, Field } from '../forms';
import { takePhoto } from '../photo';
import { scheduleFor } from '../schedules';
import { add, refresh, roomOf, rows, settings, sync, useStore, uuid } from '../store';
import { Btn, Card, Chip, Input, Page, T } from '../ui';

const NOT_WHOLE = ['bags', 'unit_price_kes', 'amount_kes', 'cost_kes', 'average_weight_g', 'uniformity_pct', 'target_weight_g', 'length_m', 'width_m', 'price_per_bird_kes', 'dress_out_cost_kes', 'avg_weight_kg', 'chick_cost_kes'];
const label = (s: string) => s.replace(/_/g, ' ');
const ONLINE = ['room', 'section', 'batch'];   // set-up actions that need the internet

export default function FormScreen({ route, navigation }: any) {
  const key: string = route.params.key, def = FORMS[key], st = useStore(), farm = st.farm!;
  const sections = rows('house_status'), rooms = rows('rooms'), batches = rows('batches').filter(b => b.status === 'open');
  const [v, setV] = useState<Record<string, string>>(() => {
    const o: Record<string, string> = {};
    for (const f of def.fields) {
      if (f.d !== undefined) o[f.n] = String(f.d);
      else if (f.t === 'house') o[f.n] = sections[0]?.id || '';
      else if (f.t === 'occupied') o[f.n] = sections.find(h => h.batch_id && h.live_birds > 0)?.id || '';
      else if (f.t === 'empty') o[f.n] = sections.find(h => !h.batch_id || h.live_birds <= 0)?.id || '';
      else if (f.t === 'room') o[f.n] = rooms.length === 1 ? rooms[0].id : '';
      else if (f.t === 'batch') o[f.n] = batches.length === 1 ? batches[0].id : '';
      else if (Array.isArray(f.t)) o[f.n] = f.t[0];
      else if (f.t === 'date') o[f.n] = day();
    }
    if (key === 'batch') o.name = 'Batch ' + day();
    return o;
  });
  const [more, setMore] = useState(false), [busy, setBusy] = useState(false), [photo, setPhoto] = useState<string | null>(null);
  const set = (n: string, x: string) => setV(p => ({ ...p, [n]: x }));
  const main = def.fields.find(f => f.t === 'number')!;
  const shown = def.fields.filter(f => !f.opt || more);
  const sec = (id: string) => sections.find(h => h.id === id);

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
    if ((key === 'sell' && !row.trays) || (key === 'feed' && !row.bags) || (key === 'offtake' && !row.birds) || (key === 'transfer' && !row.birds) || (key === 'batch' && !row.birds_placed)) return Alert.alert('Enter more than zero');
    if (key === 'sell' && row.payment_method === 'credit' && !row.buyer_name) return Alert.alert('A credit sale needs the buyer name');
    if ((row.length_m && !row.width_m) || (!row.length_m && row.width_m)) return Alert.alert('Enter both length and width, or leave both empty');
    const house = sec(row.house_id);
    setBusy(true);
    try {
      if (ONLINE.includes(key)) {
        const base = { farm_id: farm.id, device_id: st.device };
        if (key === 'room') { const r = await client().from('poultry_rooms').insert({ ...base, name: row.name }); if (r.error) throw r.error; }
        if (key === 'section') { const r = await client().from('poultry_houses').insert({ ...base, name: row.name, room_id: row.room_id || null, length_m: row.length_m ?? null, width_m: row.width_m ?? null }); if (r.error) throw r.error; }
        if (key === 'batch') {
          if (!house) { setBusy(false); return Alert.alert('Add a section first (Record, then Add section).'); }
          if (house.batch_id && house.live_birds > 0) { setBusy(false); return Alert.alert('That section still holds birds. Choose an empty section.'); }
          const rest = restWindow(roomOf(house), settings());
          if (rest && !rest.ready && !(await new Promise(ok => Alert.alert('Room is still resting', `${rest.daysLeft} days left of the rest period. Place the batch anyway?`, [{ text: 'Cancel', style: 'cancel', onPress: () => ok(false) }, { text: 'Place anyway', onPress: () => ok(true) }])))) { setBusy(false); return; }
          const b = { id: uuid(), ...base, name: row.name || 'Batch ' + day(), bird_type: row.bird_type, placed_on: row.placed_on || day(), age_on_arrival_days: row.age_on_arrival_days, birds_placed: row.birds_placed, chick_cost_kes: row.chick_cost_kes ?? 0 };
          let r: any = await client().from('poultry_batches').insert(b); if (r.error) throw r.error;
          r = await client().from('poultry_batch_moves').insert({ ...base, batch_id: b.id, to_house_id: house.id, birds: b.birds_placed, move_date: b.placed_on, kind: 'placement' }); if (r.error) throw r.error;
          r = await client().from('poultry_vaccinations').insert(scheduleFor(b.bird_type, b.age_on_arrival_days, b.placed_on).map(x => ({ ...x, farm_id: farm.id, house_id: house.id, batch_id: b.id })));
          if (r.error) Alert.alert('Batch placed, schedule failed', r.error.message);
        }
        await refresh(); return navigation.goBack();
      }
      if (key === 'transfer') {
        const to = sec(row.to_house_id);
        if (!house?.batch_id || !to) { setBusy(false); return Alert.alert('Choose the sections'); }
        if (house.id === to.id) { setBusy(false); return Alert.alert('Choose two different sections'); }
        if (row.birds > house.live_birds) { setBusy(false); return Alert.alert(`Only ${house.live_birds} birds are in ${house.name}`); }
        if (to.batch_id && to.batch_id !== house.batch_id && to.live_birds > 0) { setBusy(false); return Alert.alert(`${to.name} already holds another batch`); }
        add('batch_moves', { batch_id: house.batch_id, from_house_id: house.id, to_house_id: to.id, birds: row.birds, move_date: day(), kind: 'transfer' }); sync(); return navigation.goBack();
      }
      if (key === 'offtake') {
        if (!house || row.birds > house.live_birds) { setBusy(false); return Alert.alert(`Only ${house?.live_birds ?? 0} birds are in that section`); }
        add('bird_sales', { ...row, batch_id: house.batch_id, amount_kes: Math.round(row.birds * row.price_per_bird_kes * 100) / 100, sale_date: day() }); sync(); return navigation.goBack();
      }
      if (key === 'expense') { if (!row.batch_id) delete row.batch_id; add('expenses', { ...row, expense_date: day() }); sync(); return navigation.goBack(); }
      if (key === 'sell') Object.assign(row, { sale_date: day(), receipt_no: st.device.slice(0, 4) + '-' + Date.now().toString(36) });
      else if (key === 'buy' || key === 'fcount') Object.assign(row, { entry_date: day(), entry_type: key === 'buy' ? 'purchase' : 'count' });
      else if (key === 'ecount') row.count_date = day();
      else if (key === 'pay') row.paid_date = day();
      else if (key !== 'treat') row.log_date = day();
      if (key === 'feed' && house) row.feed_type = feedTypeOf(house.age_days);
      if (key === 'death' && house) {
        const today = sum(rows('mortality').filter(r => r.house_id === house.id && r.log_date === day()), r => r.deaths) + row.deaths;
        if (row.deaths + (row.culls || 0) > house.live_birds) { setBusy(false); return Alert.alert(`Only ${house.live_birds} birds are in ${house.name}`); }
        if (highDailyDeaths(today, house.live_birds) && !photo) { setBusy(false); return Alert.alert('Deaths today are above 0.1% of this section', 'Add a photo before saving.'); }
      }
      const saved = add(def.table, row);
      if (key === 'death' && photo) add('photos', { mortality_id: saved.id, image: photo });
      sync();
      if (key === 'sell') navigation.replace('Receipt', { row: saved }); else navigation.goBack();
    } catch (e: any) { setBusy(false); Alert.alert('Could not save', e.message); }
  };

  const options = (f: Field): [string, string][] => {
    if (f.t === 'house') return sections.filter(h => f.n !== 'to_house_id' || h.id !== v.from_house_id).map(h => [h.id, h.name + (h.batch_id ? ` (${h.live_birds})` : ' (empty)')]);
    if (f.t === 'occupied') return sections.filter(h => h.batch_id && h.live_birds > 0).map(h => [h.id, `${h.name} (${h.live_birds})`]);
    if (f.t === 'empty') return sections.filter(h => !h.batch_id || h.live_birds <= 0).map(h => [h.id, h.name]);
    if (f.t === 'room') return [['', 'No room'], ...rooms.map(r => [r.id, r.name] as [string, string])];
    if (f.t === 'batch') return [['', 'Whole farm'], ...batches.map(b => [b.id, b.name] as [string, string])];
    return (f.t as string[]).map(o => [o, label(o)]);
  };
  const isPick = (f: Field) => typeof f.t !== 'string' || ['house', 'occupied', 'empty', 'room', 'batch'].includes(f.t);
  const pick = (f: Field) => {
    const opts = options(f);
    return <View key={f.n} style={{ gap: 6 }}><T muted size={13}>{f.l}</T>{opts.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{opts.map(([id, name]) => <Chip key={id} label={name} on={v[f.n] === id} onPress={() => set(f.n, id)} />)}</View> : <T muted size={13}>None available.</T>}</View>;
  };
  return (
    <Page>
      {shown.map(f => isPick(f) ? pick(f) : (
        <Input key={f.n} label={f.l} big={f === main && !!def.chips} value={v[f.n] ?? ''} onChangeText={x => set(f.n, x)} keyboardType={f.t === 'number' ? (f.dec ? 'decimal-pad' : 'number-pad') : 'default'} autoCapitalize={f.t === 'text' ? 'words' : 'none'} />
      ))}
      {def.chips ? <View style={{ flexDirection: 'row', gap: 8 }}>{def.chips.map(c => <View key={c} style={{ flex: 1 }}><Btn kind="soft" label={'+' + c} onPress={() => set(main.n, String((Number(v[main.n]) || 0) + c))} /></View>)}</View> : null}
      {key === 'death' ? <Card style={{ gap: 8 }}><T muted size={13}>Photo (needed when deaths are high)</T><Btn kind="soft" label={photo ? 'Photo added. Retake' : 'Take photo'} onPress={async () => { const p = await takePhoto(); if (p) setPhoto(p); }} /></Card> : null}
      {def.fields.some(f => f.opt) && !more ? <Btn kind="soft" label="+ Add breakdown / another item" onPress={() => setMore(true)} /> : null}
      <Btn label={busy ? 'Saving…' : 'Save'} onPress={submit} disabled={busy} style={{ minHeight: 58 }} />
      <T muted size={12}>{ONLINE.includes(key) ? 'This needs an internet connection.' : 'Saved on the phone first. It sends when the network is back.'}</T>
    </Page>
  );
}
