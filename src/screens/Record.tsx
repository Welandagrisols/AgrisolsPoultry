import React from 'react';
import { View } from 'react-native';
import { BOSS, FORMS, canDo } from '../forms';
import { useStore } from '../store';
import { Btn, Page, T } from '../ui';

const GROUPS: [string, string[]][] = [['Eggs', ['eggs', 'store', 'ecount']], ['Feed', ['feed', 'buy', 'fcount']], ['Birds', ['death', 'transfer', 'offtake']], ['Sales and money', ['sell', 'pay', 'expense']]];
export default function Record({ navigation }: any) {
  const role = useStore().farm!.role;
  return (
    <Page>
      {canDo(role, 'attendant') ? <Btn big label="Daily log" onPress={() => navigation.navigate('DailyLog')} /> : null}
      {GROUPS.map(([g, keys]) => {
        const ok = keys.filter(k => canDo(role, ...FORMS[k].roles));
        return ok.length ? (
          <View key={g} style={{ gap: 8 }}>
            <T bold>{g}</T>
            {ok.map(k => <Btn key={k} kind="soft" label={FORMS[k].title} onPress={() => navigation.navigate('Form', { key: k })} />)}
          </View>
        ) : null;
      })}
      {BOSS.includes(role) ? <><T bold>Farm set-up</T><Btn kind="soft" label="Rooms, sections and settings" onPress={() => navigation.navigate('FarmSetup')} /><Btn kind="soft" label="Batches, closeout and rest" onPress={() => navigation.navigate('Batches')} /></> : null}
      {BOSS.includes(role) ? null : <T muted size={12}>You only see the records your role can add.</T>}
    </Page>
  );
}
