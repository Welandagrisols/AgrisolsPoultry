import React, { useEffect, useState } from 'react';
import { Share, View } from 'react-native';
import { client } from '../client';
import { Row, day } from '../calc';
import { daySummary } from '../reports';
import { printSlip, slipText } from '../print';
import { shareSlip } from '../share';
import { roomOf, rows, settings, useStore } from '../store';
import { Btn, Card, Chip, Page, T } from '../ui';

export function Slip() {
  const st = useStore(), sections = rows('house_status').filter(h => h.batch_id), [id, setId] = useState(sections[0]?.id || ''), [people, setPeople] = useState<Record<string, string>>({});
  useEffect(() => { try { client().rpc('poultry_people', { p_farm: st.farm!.id }).then(r => { if (!r.error) setPeople(Object.fromEntries((r.data as Row[]).map(p => [p.user_id, p.email]))); }, () => {}); } catch { /* names are optional */ } }, [st.farm!.id]);
  const sec = sections.find(h => h.id === id);
  if (!sec) return <Page><T muted>No section holds a batch right now.</T></Page>;
  const sum = daySummary({ farm: st.farm!.name, date: day(), section: sec, log: rows('daily_logs').find(l => l.house_id === id), check: rows('daily_checks').find(c => c.house_id === id && c.biosecurity_signed), settings: settings(), room: roomOf(sec), feedBuys: rows('feed_ledger'), people });
  return (
    <Page>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{sections.map(h => <Chip key={h.id} label={h.name} on={h.id === id} onPress={() => setId(h.id)} />)}</View>
      <Card style={{ gap: 4 }}><T bold>{sum.title}</T>{sum.lines.map(([a, b]) => <View key={a} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T muted size={13}>{a}</T><T bold size={13}>{b}</T></View>)}{sum.alerts.map(a => <T key={a} size={13} style={{ color: '#B91C1C' }}>! {a}</T>)}</Card>
      <Btn label="Print slip" onPress={() => printSlip(sum)} />
      <Btn kind="soft" label="Share as PDF" onPress={() => shareSlip(sum)} />
      <Btn kind="soft" label="Share as text" onPress={() => Share.share({ message: slipText(sum).join('\n') })} />
    </Page>
  );
}
