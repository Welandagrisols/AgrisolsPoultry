import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { CONFIG } from './config';

type Cfg = { url: string; key: string };
let override: Cfg | null = null, c: SupabaseClient | null = null;
const cfg = (): Cfg => (override ?? CONFIG);
export const validCfg = (x: Cfg) => /^https?:\/\/\S+$/.test(x.url.trim()) && x.key.trim().length > 20 && !x.key.startsWith('PASTE');
export const isConfigured = () => validCfg(CONFIG) || (!!override && validCfg(override));
export const setConfig = (x: Cfg) => { override = { url: x.url.trim().replace(/\/+$/, ''), key: x.key.trim() }; c = null; };
export const saveConfig = async (x: Cfg) => { setConfig(x); await AsyncStorage.setItem('cfg', JSON.stringify(override)); };
export const loadConfig = async () => { const raw = await AsyncStorage.getItem('cfg'); if (raw && !validCfg(CONFIG)) setConfig(JSON.parse(raw)); };
export const client = () => c ?? (c = createClient(validCfg(CONFIG) ? CONFIG.url : cfg().url, validCfg(CONFIG) ? CONFIG.key : cfg().key, { auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false } }));
export const setClient = (x: SupabaseClient) => { c = x; };
