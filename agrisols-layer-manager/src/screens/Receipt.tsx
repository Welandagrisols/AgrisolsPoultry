import React from 'react';
import { Share } from 'react-native';
import { kes } from '../calc';
import { printReceipt } from '../print';
import { useStore } from '../store';
import { Btn, Card, Page, T } from '../ui';

export const receiptText = (farm: string, r: any) => [farm, 'Receipt ' + r.receipt_no, r.sale_date, r.buyer_name ? 'Buyer: ' + r.buyer_name : '', `${r.trays} trays x ${r.unit_price_kes}`, 'TOTAL ' + kes(r.trays * r.unit_price_kes), 'Paid by ' + r.payment_method, 'Powered by Agrisols Systems'].filter(Boolean).join('\n');
export default function Receipt({ route, navigation }: any) {
  const r = route.params.row, farm = useStore().farm!.name;
  return (
    <Page>
      <Card style={{ gap: 4 }}>
        <T bold size={17}>{farm}</T><T muted>Receipt {r.receipt_no}</T><T>{r.sale_date}</T>{r.buyer_name ? <T>{r.buyer_name}</T> : null}
        <T>{r.trays} trays × {r.unit_price_kes}</T><T bold size={24}>{kes(r.trays * r.unit_price_kes)}</T><T muted>{r.payment_method}</T><T muted size={12}>Powered by Agrisols Systems</T>
      </Card>
      <Btn label="Print receipt" onPress={() => printReceipt(farm, r)} />
      <Btn kind="soft" label="Share receipt" onPress={() => Share.share({ message: receiptText(farm, r) })} />
      <Btn kind="dark" label="Done" onPress={() => navigation.goBack()} />
    </Page>
  );
}
