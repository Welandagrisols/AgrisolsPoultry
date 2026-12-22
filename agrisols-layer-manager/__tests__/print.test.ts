import { receiptText } from '../src/print';
test('receipt fits 58mm paper and carries the brand line', () => {
  const t = receiptText('Nakuru Layers Farm and Egg Distributors Limited', { receipt_no: 'ab12-lx9k3', sale_date: '2026-12-19', buyer_name: 'Mama Njeri Wanjiru of Gilgil Market', trays: 20, unit_price_kes: 360, payment_method: 'mpesa', payment_reference: 'SLK1234567' }, true);
  const lines = [...t.head, ...t.body, ...t.foot].flatMap(l => l.split('\n'));
  expect(Math.max(...lines.map(l => l.length))).toBeLessThanOrEqual(32);
  expect(lines.find(l => l.startsWith('TOTAL KES'))).toMatch(/^TOTAL KES +7,200$/);
  expect(lines.find(l => l.startsWith('TOTAL KES'))!.length).toBe(32);
  expect(t.foot[0]).toBe('Powered by Agrisols Systems');
});
