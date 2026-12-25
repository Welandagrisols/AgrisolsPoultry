import 'react-native-gesture-handler';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useFonts, Montserrat_700Bold } from '@expo-google-fonts/montserrat';
import { Inter_400Regular, Inter_700Bold } from '@expo-google-fonts/inter';
import { C, F } from './src/theme';
import { day } from './src/calc';
import { hydrate, useStore } from './src/store';
import { AppHeader } from './src/ui';
import { FarmPicker, Login, Setup, Signup } from './src/screens/Auth';
import { isConfigured, loadConfig } from './src/client';
import Home from './src/screens/Home';
import Record from './src/screens/Record';
import FormScreen from './src/screens/Form';
import Receipt from './src/screens/Receipt';
import { DailyCheck, Health } from './src/screens/Health';
import { Export, Fix, Report, ReportsHub, Sales, Staff } from './src/screens/Reports';
import { canDo } from './src/forms';
import { PinGate } from './src/Lock';
import DailyLog from './src/screens/DailyLog';
import { Batches, FarmSetup } from './src/screens/Farm';
import { Slip } from './src/screens/Slip';

const Stack = createNativeStackNavigator(), Tab = createBottomTabNavigator();
const icons: Record<string, any> = { Home: 'home', Record: 'create', Health: 'medkit', Reports: 'stats-chart' };
function Tabs() {
  const role = useStore().farm!.role;
  return (
    <Tab.Navigator screenOptions={({ route }) => ({ headerShown: false, tabBarActiveTintColor: C.teal, tabBarLabelStyle: { fontFamily: F.bold, fontSize: 12 }, tabBarIcon: ({ color, size }) => <Ionicons name={icons[route.name]} size={size} color={color} /> })}>
      <Tab.Screen name="Home" component={Home} /><Tab.Screen name="Record" component={Record} /><Tab.Screen name="Health" component={Health} />{canDo(role, 'cashier') ? <Tab.Screen name="Reports" component={ReportsHub} /> : null}
    </Tab.Navigator>
  );
}
export default function App() {
  const [fonts] = useFonts({ Montserrat_700Bold, Inter_400Regular, Inter_700Bold });
  const st = useStore();
  const [cfgOk, setCfgOk] = useState<boolean | null>(null);
  useEffect(() => { hydrate(); loadConfig().then(() => setCfgOk(isConfigured())); }, []);
  if (!fonts || !st.ready || cfgOk === null) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={C.teal} /></View>;
  if (!cfgOk) return <Setup onDone={() => setCfgOk(true)} />;
  const sub = st.farm ? `${st.farm.name} · ${st.farm.role} · ${day()}` : 'Powered by Agrisols Systems';
  const hdr = (title: string) => ({ header: () => <AppHeader title={title} sub={sub} /> });
  return (
    <PinGate>
    <NavigationContainer>
      <StatusBar style="light" />
      <Stack.Navigator>
        {!st.user ? <>
            <Stack.Screen name="Login" component={Login} options={{ headerShown: false }} />
            <Stack.Screen name="Signup" component={Signup} options={{ headerShown: false }} />
          </>
          : !st.farm ? <Stack.Screen name="Farm" component={FarmPicker} options={hdr('Layer Manager')} />
          : <>
            <Stack.Screen name="Tabs" component={Tabs} options={hdr('Layer Manager')} />
            <Stack.Screen name="Form" component={FormScreen} options={({ route }: any) => hdr(require('./src/forms').FORMS[route.params.key].title)} />
            <Stack.Screen name="Receipt" component={Receipt} options={hdr('Receipt')} />
            <Stack.Screen name="DailyCheck" component={DailyCheck} options={hdr('Daily check')} />
            <Stack.Screen name="DailyLog" component={DailyLog} options={hdr('Daily log')} />
            <Stack.Screen name="FarmSetup" component={FarmSetup} options={hdr('Rooms and sections')} />
            <Stack.Screen name="Batches" component={Batches} options={hdr('Batches')} />
            <Stack.Screen name="Slip" component={Slip} options={hdr('Daily control slip')} />
            <Stack.Screen name="Report" component={Report} options={hdr('Report')} />
            <Stack.Screen name="Sales" component={Sales} options={hdr('Recent sales')} />
            <Stack.Screen name="Export" component={Export} options={hdr('Export reports')} />
            <Stack.Screen name="Staff" component={Staff} options={hdr('Staff')} />
            <Stack.Screen name="Fix" component={Fix} options={hdr("Today's entries")} />
          </>}
      </Stack.Navigator>
    </NavigationContainer>
    </PinGate>
  );
}
