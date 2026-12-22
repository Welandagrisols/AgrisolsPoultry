import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { CONFIG } from './config';

let c: SupabaseClient | null = null;
export const client = () => c ?? (c = createClient(CONFIG.url, CONFIG.key, { auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false } }));
export const setClient = (x: SupabaseClient) => { c = x; };
