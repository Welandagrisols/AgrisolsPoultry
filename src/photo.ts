import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';

export async function takePhoto(): Promise<string | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) { Alert.alert('Camera permission is needed for the photo.'); return null; }
  const r = await ImagePicker.launchCameraAsync({ quality: 0.5 });
  if (r.canceled) return null;
  const m = await ImageManipulator.manipulateAsync(r.assets[0].uri, [{ resize: { width: 800 } }], { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG, base64: true });
  return 'data:image/jpeg;base64,' + m.base64;
}
