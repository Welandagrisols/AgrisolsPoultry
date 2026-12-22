import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';

export async function shareCsv(name: string, text: string) {
  const f = new File(Paths.cache, name);
  if (f.exists) f.delete();
  f.create(); f.write('\ufeff' + text);
  await Sharing.shareAsync(f.uri, { mimeType: 'text/csv', dialogTitle: name });
}
export async function sharePdf(html: string) {
  const r = await Print.printToFileAsync({ html });
  await Sharing.shareAsync(r.uri, { mimeType: 'application/pdf' });
}
