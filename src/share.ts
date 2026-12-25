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

import type { Summary } from './reports';
const esc = (s: any) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
export const slipHtml = (s: Summary) => `<html><body style="font-family:sans-serif;max-width:420px"><h3>${esc(s.title)}</h3><table style="width:100%;border-collapse:collapse">${s.lines.map(([a, b]) => `<tr><td style="padding:4px;color:#475569">${esc(a)}</td><td style="padding:4px;text-align:right"><b>${esc(b)}</b></td></tr>`).join('')}</table>${s.alerts.map(a => `<p style="background:#FEE2E2;color:#B91C1C;padding:8px;border-radius:6px"><b>${esc(a)}</b></p>`).join('')}<p style="color:#475569;font-size:12px">Powered by Agrisols Systems</p></body></html>`;
export const shareSlip = (s: Summary) => sharePdf(slipHtml(s));
