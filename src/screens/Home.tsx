import React, { useCallback, useEffect, useState } from 'react';
import { AppState, RefreshControl, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Alert as A, DENSITY_LABEL, alerts, cumMortalityPct, density, eggsOf, flagOn, greenCheck, incubation, isLaying, layRate, mortalityAlert, restWindow, stageOf, sum, weeksOf } from '../calc';
import { C } from '../theme';
import { canDo } from '../forms';
import { dropQueued, refresh, roomOf, rows, settings, useStore } from '../store';
import { Banner, Btn, Card, Page, Stat, T } from '../ui';

export default function Home({ navigation }: any) {
  const st = useStore(), farm = st.farm!, role = farm.role, [busy, setBusy] = useState(false);
  const load = useCallback(async () => { setBusy(true); await refresh(); setBusy(false); }, []);
  useEffect(() => { load(); const sub = AppState.addEventListener('change', a => { if (a === 'active') refresh(); }); return () => sub.remove(); }, [farm.id, load]);
  const houses = rows('house_status'), eggs = rows('egg_logs'), mort = rows('mortality');
  const list = alerts({ houses, eggs, receipts: rows('store_receipts'), issues: rows('feed_issues'), vaccinations: rows('vaccinations'), boss: canDo(role) });
  const sett = settings(), extra: A[] = [], seen = new Set<string>();
  for (const h of houses) {
    const d = density(h.live_birds, h.length_m, h.width_m);
    if (d && d.status !== 'safe') extra.push({ kind: d.status === 'over' ? 'red' : 'amber', text: `${h.name}: ${d.perM2} birds per m², ${DENSITY_LABEL[d.status]}` });
    const pct = cumMortalityPct(h.birds_placed, h.lost_total);
    if (h.batch_id && !seen.has(h.batch_id) && mortalityAlert(pct)) { seen.add(h.batch_id); extra.push({ kind: 'red', text: `${h.batch_name || h.name}: ${pct}% of the batch has died` }); }
    const log = rows('daily_logs').find(l => l.house_id === h.id);
    if (log) greenCheck({ enabled: flagOn('enable_green_feed', roomOf(h), sett), ageDays: h.age_days, mashKg: log.mash_kg, greenKg: log.green_kg }).warnings.forEach(w => extra.push({ kind: 'amber', text: `${h.name}: ${w}` }));
    const inc = incubation(h.incubation_started_on, roomOf(h), sett);
    if (inc?.next) extra.push({ kind: 'amber', text: `${h.name}: ${inc.next.name} ${inc.next.inDays ? `in ${inc.next.inDays} days` : 'today'}` });
  }
  for (const r of rows('rooms')) { const w = restWindow(r, sett); if (w) extra.push({ kind: 'amber', text: w.ready ? `${r.name}: rest finished, ready for the next batch` : `${r.name}: resting, ${w.daysLeft} days left` }); }
  const rate = layRate(houses, eggs), failed = st.queue.find(q => q.error);
  const big: [string, string, boolean][] = [['eggs', 'Collect Eggs', canDo(role, 'attendant')], ['feed', 'Issue Feed', canDo(role, 'storekeeper')], ['death', 'Deaths / Culls', canDo(role, 'attendant')], ['sell', 'POS & Print', canDo(role, 'seller', 'cashier', 'storekeeper')]];
  return (
    <Page refreshControl={<RefreshControl refreshing={busy} onRefresh={load} />}>
      {canDo(role, 'attendant') ? (
        <LinearGradient colors={[C.navy2, C.teal]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 16, padding: 16, flexDirection: 'row', flexWrap: 'wrap' }}>
          <Stat v={sum(eggs, r => r.full_trays)} l="Today's trays" /><Stat v={rate == null ? '–' : rate + '%'} l="Lay rate" />
          <Stat v={sum(houses, h => h.live_birds).toLocaleString('en-US')} l="Live birds" /><Stat v={sum(mort, r => r.deaths)} l="Deaths, 7 days" />
        </LinearGradient>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {big.filter(b => b[2]).map(b => <View key={b[0]} style={{ width: '48%' }}><Btn big label={b[1]} onPress={() => navigation.navigate('Form', { key: b[0] })} /></View>)}
      </View>
      {[...list, ...extra].map((a, i) => <Banner key={i} kind={a.kind} text={a.text} />)}
      {houses.length === 0 ? <Card><T muted>No sections yet.{canDo(role) ? ' Open the Record tab, then Add section.' : ''}</T></Card> : null}
      {houses.map(h => {
        const dn = density(h.live_birds, h.length_m, h.width_m), lay = h.bird_type === 'layers' && isLaying(h.age_days) && canDo(role, 'attendant') && h.live_birds ? Math.round(100 * sum(eggs.filter(e => e.house_id === h.id), eggsOf) / h.live_birds) + '% lay' : '';
        return (
          <Card key={h.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flexShrink: 1 }}><T bold>{h.name}</T><T muted size={13}>{h.batch_id ? `${h.batch_name} · ${h.bird_type} · week ${weeksOf(h.age_days)}${h.bird_type === 'layers' ? ' · ' + stageOf(h.age_days) : ''}` : 'Empty'}</T></View>
            <View style={{ alignItems: 'flex-end' }}><T bold>{Number(h.live_birds).toLocaleString('en-US')} birds</T>{lay ? <T muted size={13}>{lay}</T> : null}{dn ? <T muted size={13}>{dn.perM2} birds per m² · {DENSITY_LABEL[dn.status]}</T> : null}</View>
          </Card>
        );
      })}
      {st.queue.length ? <Banner kind="amber" text={`${st.queue.length} waiting to send${failed ? ': ' + failed.error : ''}`} /> : null}
      {failed ? <Btn kind="soft" label="Remove rejected record" onPress={() => dropQueued(failed)} /> : null}
      <T muted size={12} style={{ textAlign: 'center' }}>Powered by Agrisols Systems</T>
    </Page>
  );
}
