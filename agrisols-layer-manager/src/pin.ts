import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
const hash = (p: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, 'agrisols:' + p);
export const hasPin = async () => !!(await AsyncStorage.getItem('pin'));
export const setPin = async (p: string) => AsyncStorage.setItem('pin', await hash(p));
export const checkPin = async (p: string) => (await hash(p)) === (await AsyncStorage.getItem('pin'));
