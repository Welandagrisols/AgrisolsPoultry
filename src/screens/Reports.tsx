import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Image, View } from 'react-native';
import { C } from '../theme';
import { Row, day, kes, sum } from '../calc';
import { FORMS, canDo } from '../forms';
import { client } from '../client';
import * as R from '../reports';
import { every, refresh, rows, sync, useStore } from '../store';
import { setPin } from '../pin';
import { Banner, Btn, Card, Chip, Input, Page, PromptModal, T } from '../ui';
import { receiptText } from './Receipt';
import { Share } from 'react-native';
import { shareCsv, sharePdf } from '../share';
import { printReceipt } from '../print';

export function ReportsHub({ navigation }: any) {
  const role = useStore().farm!.role, boss = canDo(role), go = (name: string, p?: any) => navigation.navigate(name, p);
  const items: [string, () => void, boolean][] = [
    ['Stock check', () => go('Report', { kind: 'stock' }), boss], ['Profit and cost per tray', () => go('Report', { kind: 'profit', ago: 0 }), boss],
    ['Who owes us', () => go('Report', { kind: 'credit' }), canDo(role, 'cashier')], ['Performance', () => go('Report', { kind: 'perf' }), boss],
    ['Recent sales: reprint or void', () => go('Sales'), boss], ['Export reports', () => go('Export'), boss],
    ['Edits and late entries', () => go('Report', { kind: 'audit' }), ['admin', 'owner'].includes(role)], ['Mortality photos', () => go('Report', { kind: 'photos' }), boss],
    ['Batches: profit, closeout, rest', () => go('Batches'), boss], ['Rooms, sections and settings', () => go('FarmSetup'), boss], ['Daily control slip: print or share', () => go('Slip'), boss],
    ["Correct today's entries", () => go('Fix'), boss], ['Staff', () => go('Staff'), ['admin', 'owner'].includes(role)],
  ];
  return <Page>{items.filter(i => i[2]).map(i => <Btn key={i[0]} kind="soft" label={i[0]} onPress={i[1]} />)}<PinButton /></Page>;
}
export function PinButton() {
  const [ask, setAsk] = useState(false);
  return <><Btn kind="dark" label="Set phone PIN" onPress={() => setAsk(true)} /><PromptModal visible={ask} title="New 4-digit PIN for this phone" onCancel={() => setAsk(false)} onDone={p => { setAsk(false); if (!/^\d{4}$/.test(p)) return Alert.alert('Use 4 digits'); setPin(p).then(() => Alert.alert('PIN set')); }} /></>;
}
const Blocks = ({ blocks }: { blocks: R.Block[] }) => <>{blocks.map((b, i) => b.tone && b.text && !b.title && !b.lines ? <Banner key={i} kind={b.tone} text={b.text} /> : (
  <Card key={i} style={{ gap: 6, backgroundColor: b.tone === 'red' ? C.redBg : b.tone === 'amber' ? C.amberBg : '#fff' }}>
    {b.title ? <T bold>{b.title}</T> : null}{b.lines?.map(([a, v]) => <View key={a} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T muted>{a}</T><T bold>{v}</T></View>)}
    {b.text ? <T muted={!b.tone} size={13}>{b.text}</T> : null}{b.image ? <Image source={{ uri: b.image }} style={{ width: '100%', height: 220, borderRadius: 8 }} resizeMode="cover" /> : null}
  </Card>))}</>;

export function Report({ route }: any) {
  const { kind } = route.params, [ago, setAgo] = useState<number>(route.params.ago || 0), [blocks, setBlocks] = useState<R.Block[] | null>(null), [err, setErr] = useState(''), [title, setTitle] = useState('');
  const load = useCallback(async () => {
    setBlocks(null); setErr('');
    try {
      await sync();
      if (kind === 'stock') setBlocks(await R.stockCheck()); else if (kind === 'credit') setBlocks(await R.credit()); else if (kind === 'perf') setBlocks(await R.performance());
      else if (kind === 'audit') setBlocks(await R.audit()); else if (kind === 'photos') setBlocks(await R.photos());
      else { const p = await R.profit(ago); setTitle(p.title); setBlocks(p.blocks); }
    } catch (e: any) { setErr('Could not load. Connect to the internet. ' + (e?.message || '')); }
  }, [kind, ago]);
  useEffect(() => { load(); }, [load]);
  return (
    <Page>
      {kind === 'profit' ? <T bold size={18}>{title}</T> : null}
      {err ? <Banner kind="red" text={err} /> : null}{blocks ? <Blocks blocks={blocks} /> : err ? null : <T muted>Working…</T>}
      {kind === 'profit' ? <Btn kind="soft" label="Month before" onPress={() => setAgo(a => a + 1)} /> : null}
      {kind === 'stock' ? <T muted size={12}>Compares your last two counts. Unsent records are not included.</T> : null}
    </Page>
  );
}

export function Sales() {
  const [list, setList] = useState<Row[] | null>(null), [err, setErr] = useState(''), farm = useStore().farm!;
  const load = useCallback(async () => {
    await sync();
    const r = await client().from('poultry_sales').select('*').eq('farm_id', farm.id).eq('status', 'valid').order('logged_at', { ascending: false }).limit(20);
    if (r.error) setErr(r.error.message); else setList(r.data);
  }, [farm.id]);
  useEffect(() => { load().catch(e => setErr(String(e?.message || e))); }, [load]);
  const voidIt = (x: Row) => Alert.alert('Void receipt ' + x.receipt_no + '?', 'This cannot be undone.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Void', style: 'destructive', onPress: async () => { const u = await client().from('poultry_sales').update({ status: 'void' }).eq('id', x.id); if (u.error) Alert.alert('Could not void', u.error.message); load(); } }]);
  return (
    <Page>
      {err ? <Banner kind="red" text={err} /> : null}
      {(list || []).map(x => (
        <Card key={x.id} style={{ gap: 6 }}>
          <T bold>{x.receipt_no} · {x.sale_date}</T><T>{x.buyer_name || 'No name'} · {x.trays} trays · {kes(x.total_kes)}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}><View style={{ flex: 1 }}><Btn label="Reprint" onPress={() => printReceipt(farm.name, x, true)} /></View><View style={{ flex: 1 }}><Btn kind="soft" label="Share" onPress={() => Share.share({ message: receiptText(farm.name, x) })} /></View><View style={{ flex: 1 }}><Btn kind="dark" label="Void" onPress={() => voidIt(x)} /></View></View>
        </Card>
      ))}
    </Page>
  );
}

const EXPORTS: [string, string][] = [['daily', 'Daily control log'], ['batch', 'Batch profit and closeout'], ['shrink', 'Shrinkage and audit'], ['prod', 'House production'], ['ledger', 'Sales and credit'], ['pnl', 'Profit and loss'], ['vet', 'Vet and vaccination']];
export function Export() {
  const [from, setFrom] = useState(day().slice(0, 8) + '01'), [to, setTo] = useState(day()), [house, setHouse] = useState(''), [busy, setBusy] = useState('');
  const houses = rows('house_status');
  const run = async (k: string, fmt: 'csv' | 'pdf') => {
    const ok = /^\d{4}-\d{2}-\d{2}$/;
    if (!ok.test(from) || !ok.test(to) || from > to) return Alert.alert('Check the dates (YYYY-MM-DD)');
    setBusy(k + fmt);
    try {
      await sync(); const t = await R.buildReport(k, from, to, house), title = `${EXPORTS.find(e => e[0] === k)![1]}, ${from} to ${to}`;
      if (fmt === 'csv') await shareCsv(`${k}_${from}_${to}.csv`, R.toCsv(t)); else await sharePdf(R.toHtml(title, t));
    } catch (e: any) { Alert.alert('Export failed', e?.message || String(e)); }
    setBusy('');
  };
  return (
    <Page>
      <Input label="From (YYYY-MM-DD)" value={from} onChangeText={setFrom} /><Input label="To (YYYY-MM-DD)" value={to} onChangeText={setTo} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}><Chip label="All houses" on={!house} onPress={() => setHouse('')} />{houses.map(h => <Chip key={h.id} label={h.name} on={house === h.id} onPress={() => setHouse(h.id)} />)}</View>
      {EXPORTS.map(([k, t]) => <Card key={k} style={{ gap: 8 }}><T bold>{t}</T><View style={{ flexDirection: 'row', gap: 8 }}><View style={{ flex: 1 }}><Btn label={busy === k + 'csv' ? 'Working…' : 'CSV'} onPress={() => run(k, 'csv')} /></View><View style={{ flex: 1 }}><Btn kind="soft" label={busy === k + 'pdf' ? 'Working…' : 'PDF'} onPress={() => run(k, 'pdf')} /></View></View></Card>)}
      <T muted size={12}>The house filter applies to production and vet reports.</T>
    </Page>
  );
}

export function Staff() {
  const farm = useStore().farm!, [list, setList] = useState<Row[]>([]), [email, setEmail] = useState(''), [role, setRole] = useState('attendant'), [err, setErr] = useState('');
  const load = useCallback(async () => { const r = await client().rpc('poultry_staff', { p_farm: farm.id }); if (r.error) setErr(r.error.message); else setList((r.data as Row[]) || []); }, [farm.id]);
  useEffect(() => { load().catch(e => setErr(String(e?.message || e))); }, [load]);
  const set = async (e: string, r: string) => { const x = await client().rpc('poultry_set_staff', { p_farm: farm.id, p_email: e, p_role: r }); if (x.error) return Alert.alert('Could not save', x.error.message); setEmail(''); load(); };
  return (
    <Page>
      {err ? <Banner kind="red" text={err} /> : null}
      {list.map(m => <Card key={m.email} style={{ gap: 6 }}><T bold>{m.email}</T><T muted>{m.role}</T><Btn kind="soft" label="Remove" onPress={() => Alert.alert('Remove ' + m.email + '?', 'They will also lose access in Farm Diary.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => set(m.email, 'remove') }])} /></Card>)}
      <Card style={{ gap: 10 }}><T bold>Add or change someone</T><T muted size={12}>Create their login in Supabase first (Authentication, Add user).</T>
        <Input label="Email of their login" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{['attendant', 'storekeeper', 'seller', 'cashier', 'manager'].map(r => <Chip key={r} label={r} on={role === r} onPress={() => setRole(r)} />)}</View>
        <Btn label="Save" onPress={() => set(email.trim(), role)} /></Card>
    </Page>
  );
}

const FIXABLE: [string, string, string][] = [['egg_logs', 'full_trays', 'Trays collected'], ['store_receipts', 'trays_received', 'Trays in store'], ['feed_issues', 'bags', 'Feed bags'], ['mortality', 'deaths', 'Deaths']];
export function Fix() {
  const [list, setList] = useState<{ t: string; col: string; label: string; r: Row }[]>([]), [edit, setEdit] = useState<any>(null);
  const names = Object.fromEntries(rows('house_status').map(h => [h.id, h.name]));
  const load = useCallback(async () => { await sync(); const out: any[] = []; for (const [t, col, label] of FIXABLE) for (const r of await every(t, q => q.eq('log_date', day()))) out.push({ t, col, label, r }); setList(out); }, []);
  useEffect(() => { load().catch(() => {}); }, [load]);
  return (
    <Page>
      {list.length === 0 ? <T muted>None yet today.</T> : null}
      {list.map(x => <Card key={x.r.id} style={{ gap: 6 }}><T>{x.label}: <T bold>{x.r[x.col]}</T> · {names[x.r.house_id]}</T><Btn kind="soft" label="Correct" onPress={() => setEdit(x)} /></Card>)}
      <PromptModal visible={!!edit} title={edit ? 'Correct ' + edit.label : ''} onCancel={() => setEdit(null)} onDone={async v => {
        const n = Number(v), x = edit; setEdit(null);
        if (v === '' || !(n >= 0) || (x.col !== 'bags' && !Number.isInteger(n))) return Alert.alert('Enter a valid number');
        const u = await client().from('poultry_' + x.t).update({ [x.col]: n }).eq('id', x.r.id); if (u.error) return Alert.alert('Could not save', u.error.message);
        await refresh(); load();
      }} />
    </Page>
  );
}
