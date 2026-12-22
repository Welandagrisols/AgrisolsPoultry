import React from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, ViewStyle } from 'react-native';
import { C, F, num } from './theme';

export const Stripe = () => <View style={{ height: 6 }}>{C.stripe.map(c => <View key={c} style={{ flex: 1, backgroundColor: c }} />)}</View>;
export const AppHeader = ({ title, sub }: { title: string; sub?: string }) => (
  <View>
    <View style={s.header}>
      <Image source={require('../assets/logo.png')} style={s.logo} accessibilityLabel="Agrisols Systems" />
      <View style={{ flex: 1 }}>
        <Text style={s.h1}>{title}</Text>
        {sub ? <Text style={s.sub}>{sub}</Text> : null}
      </View>
    </View>
    <Stripe />
  </View>
);
export const Page = ({ children, refreshControl }: { children: React.ReactNode; refreshControl?: React.ReactElement<any> }) => (
  <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 40 }} refreshControl={refreshControl as any} keyboardShouldPersistTaps="handled">{children}</ScrollView>
);
export const Card = ({ children, style }: { children: React.ReactNode; style?: ViewStyle }) => <View style={[s.card, style]}>{children}</View>;
export const T = ({ children, bold, muted, size, style }: { children: React.ReactNode; bold?: boolean; muted?: boolean; size?: number; style?: any }) => (
  <Text style={[{ fontFamily: bold ? F.bold : F.body, color: muted ? C.muted : C.navy, fontSize: size || 15 }, num, style]}>{children}</Text>
);
export const Btn = ({ label, onPress, kind = 'primary', big, disabled, style }: { label: string; onPress: () => void; kind?: 'primary' | 'soft' | 'dark'; big?: boolean; disabled?: boolean; style?: ViewStyle }) => (
  <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [s.btn, big && { minHeight: 76 }, kind === 'soft' && { backgroundColor: '#E2E8F0' }, kind === 'dark' && { backgroundColor: C.navy }, (pressed || disabled) && { opacity: 0.6 }, style]}>
    <Text style={[s.btnText, kind === 'soft' && { color: C.navy }, big && { fontSize: 17 }]}>{label}</Text>
  </Pressable>
);
export const Chip = ({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={[s.chip, on && { backgroundColor: C.navy, borderColor: C.navy }]}>
    <Text style={{ fontFamily: F.bold, fontSize: 15, color: on ? '#fff' : C.navy }}>{label}</Text>
  </Pressable>
);
export const Input = (p: React.ComponentProps<typeof TextInput> & { label: string; big?: boolean }) => (
  <View style={{ gap: 4 }}>
    <T muted size={13}>{p.label}</T>
    <TextInput {...p} placeholderTextColor="#94A3B8" style={[s.input, p.big && { fontSize: 44, fontFamily: F.head, textAlign: 'center', minHeight: 90 }, num]} />
  </View>
);
export const Banner = ({ kind, text }: { kind: 'red' | 'amber'; text: string }) => (
  <View style={{ backgroundColor: kind === 'red' ? C.redBg : C.amberBg, borderRadius: 12, padding: 12 }}><Text style={{ fontFamily: F.bold, fontSize: 14, color: kind === 'red' ? C.red : C.amber }}>{text}</Text></View>
);
export const Stat = ({ v, l }: { v: string | number; l: string }) => (
  <View style={{ width: '50%', paddingVertical: 6 }}><Text style={[{ fontFamily: F.head, fontSize: 30, color: '#fff' }, num]}>{v}</Text><Text style={{ fontFamily: F.body, fontSize: 13, color: '#CBD5E1' }}>{l}</Text></View>
);
export const PromptModal = ({ visible, title, onDone, onCancel }: { visible: boolean; title: string; onDone: (v: string) => void; onCancel: () => void }) => {
  const [v, setV] = React.useState('');
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: '#0F172Acc', justifyContent: 'center', padding: 20 }}>
        <Card style={{ gap: 12 }}>
          <T bold>{title}</T><Input label="" value={v} onChangeText={setV} autoFocus />
          <Btn label="Save" onPress={() => { onDone(v.trim()); setV(''); }} /><Btn label="Cancel" kind="soft" onPress={() => { setV(''); onCancel(); }} />
        </Card>
      </View>
    </Modal>
  );
};
const s = StyleSheet.create({
  header: { backgroundColor: C.navy, paddingHorizontal: 16, paddingTop: 44, paddingBottom: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: { width: 44, height: 44, borderRadius: 11 }, h1: { fontFamily: F.head, fontSize: 18, color: '#fff' }, sub: { fontFamily: F.body, fontSize: 12, color: '#CBD5E1' },
  card: { backgroundColor: C.card, borderRadius: 14, padding: 14 },
  btn: { minHeight: 52, borderRadius: 12, backgroundColor: C.teal, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  btnText: { fontFamily: F.bold, fontSize: 15, color: '#fff', textAlign: 'center' },
  chip: { minHeight: 48, minWidth: 64, borderRadius: 12, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  input: { minHeight: 52, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, paddingHorizontal: 12, fontSize: 18, backgroundColor: '#fff', color: C.navy, fontFamily: F.body },
});
