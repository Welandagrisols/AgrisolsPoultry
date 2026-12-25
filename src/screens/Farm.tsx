import React, { useState } from 'react';
import { Alert, Switch, View } from 'react-native';
import { C } from '../theme';
import { client } from '../client';
import { FLAGS, FlagName, Row, cumMortalityPct, day, flagOn, incubation, kes, mortalityAlert, restWindow, sum } from '../calc';
import { batchSummary } from '../reports';
import { refresh, roomOf, rows, settings, useStore } from '../store';
import { Banner, Btn, Card, Chip, Page, T } from '../ui';

const NAMES: Record<FlagName, string> = { enable_temp_log: 'Temperature log', enable_green_feed: 'Green feed log', enable_biosecurity_signoff: 'Biosecurity sign-off', enable_rotation_milestones: 'Rest and incubation milestones' };

export function FarmSetup({ navigation }: any) {
  const farm = useStore().farm!, s = settings(), rooms = rows('rooms'), sections = rows('house_status');
  const run = async (p: PromiseLike<{ error: any }>) => { const r = await p; if (r.error) Alert.alert('Could not save', r.error.message); await refresh(); };
  const saveFarm = (patch: Row) => run(s ? client().from('poultry_farm_settings').update(patch).eq('id', s.id) : client().from('poultry_farm_settings').insert({ farm_id: farm.id, ...patch }));
  const saveRoom = (r: Row, patch: Row) => run(client().from('poultry_rooms').update(patch).eq('id', r.id));
  const saveSection = (h: Row, patch: Row) => run(client().from('poultry_houses').update(patch).eq('id', h.id));
  return (
    <Page>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Btn kind="soft" label="Add room" onPress={() => navigation.navigate('Form', { key: 'room' })} style={{ flexGrow: 1 }} />
        <Btn kind="soft" label="Add section" onPress={() => navigation.navigate('Form', { key: 'section' })} style={{ flexGrow: 1 }} />
        <Btn label="Place a batch" onPress={() => navigation.navigate('Form', { key: 'batch' })} style={{ flexGrow: 1 }} />
      </View>
      <T bold>Whole farm</T>
      {FLAGS.map(k => <Card key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T>{NAMES[k]}</T><Switch value={!!s?.[k]} trackColor={{ true: C.teal }} onValueChange={x => saveFarm({ [k]: x })} /></Card>)}
      {rooms.map(r => {
        const rest = restWindow(r, s);
        return (
          <Card key={r.id} style={{ gap: 8 }}>
            <T bold>{r.name}</T>
            {FLAGS.map(k => <View key={k} style={{ gap: 4 }}><T muted size={13}>{NAMES[k]}</T><View style={{ flexDirection: 'row', gap: 6 }}>
              {([['Farm', null], ['On', true], ['Off', false]] as [string, boolean | null][]).map(([l, val]) => <Chip key={l} label={l} on={(r[k] ?? null) === val} onPress={() => saveRoom(r, { [k]: val })} />)}</View></View>)}
            {flagOn('enable_rotation_milestones', r, s) ? <>
              {rest ? <T muted size={13}>{rest.ready ? 'Rest finished. Ready for the next batch.' : `Resting until ${rest.endsOn} (${rest.daysLeft} days left)`}</T> : null}
              <Btn kind="soft" label="Start 4-week rest now" onPress={() => Alert.alert('Start rest?', `${r.name} will rest for ${r.rest_weeks ?? 4} weeks from today.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Start', onPress: () => saveRoom(r, { rest_started_on: day() }) }])} /></> : null}
          </Card>
        );
      })}
      {sections.filter(h => ['kienyeji', 'sasso'].includes(h.bird_type) && flagOn('enable_rotation_milestones', roomOf(h), s)).map(h => {
        const inc = incubation(h.incubation_started_on, roomOf(h), s);
        return <Card key={h.id} style={{ gap: 6 }}><T bold>{h.name}: incubation</T>{inc ? <T muted size={13}>Day {inc.day}{inc.next ? `. Next: ${inc.next.name} in ${inc.next.inDays} days` : '. Hatch complete'}</T> : <T muted size={13}>Not started</T>}
          <Btn kind="soft" label={inc ? 'Clear incubation' : 'Start 21-day incubation today'} onPress={() => saveSection(h, { incubation_started_on: inc ? null : day() })} /></Card>;
      })}
    </Page>
  );
}

export function Batches({ navigation }: any) {
  const sections = rows('house_status'), list = rows('batches').sort((a, b) => (a.status === b.status ? b.placed_on.localeCompare(a.placed_on) : a.status === 'open' ? -1 : 1));
  const [info, setInfo] = useState<Record<string, string[]>>({}), [busy, setBusy] = useState('');
  const lines = (e: any) => [`Bird sales ${kes(e.birdRevenue)}${e.eggRevenue ? `, eggs (estimate) ${kes(e.eggRevenue)}` : ''}`, `Chicks ${kes(e.chick)}, feed ${kes(e.feedCost)}, other ${kes(e.other)}, dressing ${kes(e.dressOut)}`, `Mortality ${e.mortalityPct}%${e.fcr ? `, FCR ${e.fcr.value} (${e.fcr.unit})` : ''}`, `Profit so far ${kes(e.profit)}${e.feedCostMissing ? ' (some feed has no cost)' : ''}`];
  const details = async (b: Row) => { setBusy(b.id); try { const l = lines(await batchSummary(b)); setInfo(p => ({ ...p, [b.id]: l })); } catch (e: any) { Alert.alert('Could not load', e.message); } setBusy(''); };
  const close = async (b: Row) => {
    setBusy(b.id);
    try {
      const e = await batchSummary(b);
      setBusy('');
      Alert.alert('Close ' + b.name + '?', `${lines(e).join('\n')}\n\nThis locks the final numbers and starts the room rest if your farm uses rotation milestones.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Close batch', style: 'destructive', onPress: async () => {
        const r = await client().rpc('poultry_close_batch', { p_batch: b.id, p_date: day(), p_fcr: e.fcr?.value ?? null, p_profit: e.profit });
        if (r.error) return Alert.alert('Could not close', r.error.message);
        await refresh();
      } }]);
    } catch (e: any) { setBusy(''); Alert.alert('Could not load', e.message); }
  };
  return (
    <Page>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Btn kind="soft" label="Move birds" onPress={() => navigation.navigate('Form', { key: 'transfer' })} /></View>
        <View style={{ flex: 1 }}><Btn kind="soft" label="Sell birds" onPress={() => navigation.navigate('Form', { key: 'offtake' })} /></View>
      </View>
      {list.length === 0 ? <T muted>No batches yet.</T> : null}
      {list.map(b => {
        const where = sections.filter(h => h.batch_id === b.id), live = sum(where, h => h.live_birds), lost = Math.max(0, ...where.map(h => h.lost_total)), pct = b.status === 'closed' ? Number(b.final_mortality_pct) : cumMortalityPct(b.birds_placed, lost);
        return (
          <Card key={b.id} style={{ gap: 6, backgroundColor: b.status === 'open' && mortalityAlert(pct) ? C.redBg : '#fff' }}>
            <T bold>{b.name} · {b.bird_type}</T>
            <T muted size={13}>Placed {b.placed_on}, {b.birds_placed} birds. {b.status === 'open' ? `${live} alive in ${where.map(h => h.name).join(', ') || 'no section'}. Mortality ${pct}%${mortalityAlert(pct) ? ' (above 5%)' : ''}` : `Closed ${b.closed_on}. Mortality ${pct}%, FCR ${b.final_fcr ?? '–'}, profit ${kes(b.final_profit_kes ?? 0)}, ${b.final_birds_sold} sold`}</T>
            {(info[b.id] || []).map(l => <T key={l} size={13}>{l}</T>)}
            {b.status === 'open' ? <View style={{ flexDirection: 'row', gap: 8 }}><View style={{ flex: 1 }}><Btn kind="soft" label={busy === b.id ? 'Working…' : 'Profit so far'} onPress={() => details(b)} disabled={busy === b.id} /></View><View style={{ flex: 1 }}><Btn kind="dark" label="Close and rest" onPress={() => close(b)} disabled={busy === b.id} /></View></View> : null}
          </Card>
        );
      })}
      <Banner kind="amber" text="Egg income is not tied to a batch, so layer profit uses your average egg price. A batch can close only when no birds are left alive." />
    </Page>
  );
}
