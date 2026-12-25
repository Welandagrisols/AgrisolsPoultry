import { Alert } from 'react-native';

const W = 32; // characters on a 58 mm Sunmi receipt
const wrap = (s: string): string[] => { const out: string[] = []; let line = ''; for (const w of s.split(' ')) { let word = w; while (word.length > W) { if (line) { out.push(line); line = ''; } out.push(word.slice(0, W)); word = word.slice(W); } if ((line + ' ' + word).trim().length > W) { out.push(line); line = word; } else line = (line + ' ' + word).trim(); } if (line) out.push(line); return out; };
const two = (a: string, b: string) => (a.length + b.length < W ? a + ' '.repeat(W - a.length - b.length) + b : a + '\n' + ' '.repeat(Math.max(0, W - b.length)) + b);

export function receiptText(farm: string, r: any, copy = false): { head: string[]; body: string[]; foot: string[] } {
  const total = (r.trays * r.unit_price_kes).toLocaleString('en-US');
  return {
    head: [...wrap(farm), ...(copy ? ['** REPRINT **'] : []), 'Receipt ' + r.receipt_no, String(r.sale_date)],
    body: [...(r.buyer_name ? wrap('Buyer: ' + r.buyer_name) : []), '-'.repeat(W), two(`${r.trays} trays x ${r.unit_price_kes}`, total), two('TOTAL KES', total), two('Paid by', r.payment_method), ...(r.payment_reference ? wrap('Ref: ' + r.payment_reference) : []), '-'.repeat(W)],
    foot: ['Powered by Agrisols Systems'],
  };
}
export async function printReceipt(farm: string, r: any, copy = false) {
  let P: any;
  try { P = require('@mitsuharu/react-native-sunmi-printer-library'); await P.prepare(); }
  catch { return Alert.alert('No Sunmi printer found', 'Printing works only in the installed app on a Sunmi device. Use Share receipt instead.'); }
  try {
    const t = receiptText(farm, r, copy);
    await P.resetPrinterStyle(); await P.setAlignment('center'); await P.printText(t.head.join('\n') + '\n');
    await P.setAlignment('left'); await P.printText(t.body.join('\n') + '\n');
    await P.setAlignment('center'); await P.printText(t.foot.join('\n') + '\n'); await P.lineWrap(4);
  } catch (e: any) { Alert.alert('Print failed', e?.message || String(e)); }
}

// ---------- daily control slip (58 mm) ----------
import type { Summary } from './reports';
export function slipText(s: Summary): string[] {
  const out: string[] = [...wrap(s.title), '-'.repeat(W)];
  for (const [a, b] of s.lines) out.push(...(a.length + b.length < W ? [two(a, b)] : [a + ':', ...wrap(b)]));
  if (s.alerts.length) { out.push('-'.repeat(W), 'ALERTS'); for (const a of s.alerts) out.push(...wrap('! ' + a)); }
  out.push('-'.repeat(W), 'Powered by Agrisols Systems');
  return out.flatMap(l => l.split('\n'));
}
export async function printSlip(s: Summary) {
  let P: any;
  try { P = require('@mitsuharu/react-native-sunmi-printer-library'); await P.prepare(); }
  catch { return Alert.alert('No Sunmi printer found', 'Printing works only in the installed app on a Sunmi device. Use Share instead.'); }
  try { await P.resetPrinterStyle(); await P.setAlignment('left'); await P.printText(slipText(s).join('\n') + '\n'); await P.lineWrap(4); }
  catch (e: any) { Alert.alert('Print failed', e?.message || String(e)); }
}
