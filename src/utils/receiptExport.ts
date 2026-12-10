import type { OrderRecord, StoreProfile } from '../types/pos';
import { formatCurrency } from './posMath';

export function buildReceiptPlainText(order: OrderRecord, store: StoreProfile): string {
  const sym = store.currencySymbol || '$';
  const lines: string[] = [];
  lines.push('========================================');
  lines.push(store.storeName.toUpperCase());
  if (store.receiptHeader) lines.push(store.receiptHeader);
  lines.push(`Order: ${order.orderNumber}   (${order.fulfillmentType.replace('_', ' ').toUpperCase()})`);
  lines.push(`Date:  ${new Date(order.createdAt).toLocaleString()}`);
  lines.push(`Cashier: ${order.cashierName} · ${store.registerName}`);
  lines.push('----------------------------------------');

  for (const item of order.items) {
    const lineTotal = formatCurrency(item.unitPrice * item.qty, sym);
    lines.push(`${item.qty}x ${item.name} (${item.variantLabel})   ${lineTotal}`);
    if (item.note) {
      lines.push(`   Note: ${item.note}`);
    }
  }

  lines.push('----------------------------------------');
  lines.push(`Subtotal:        ${formatCurrency(order.subtotal, sym)}`);
  if (order.discountAmount > 0) {
    lines.push(`Discount:       -${formatCurrency(order.discountAmount, sym)}`);
  }
  lines.push(`Tax (${(order.taxRate * 100).toFixed(2)}%):  ${formatCurrency(order.taxAmount, sym)}`);
  lines.push(`TOTAL:           ${formatCurrency(order.total, sym)}`);
  lines.push('----------------------------------------');

  for (const p of order.payments) {
    const label = p.method === 'ewallet' ? 'E-Wallet' : p.method.toUpperCase();
    lines.push(`Paid (${label}):   ${formatCurrency(p.tendered, sym)}`);
    if (p.change > 0) {
      lines.push(`Change Due:      ${formatCurrency(p.change, sym)}`);
    }
  }

  if (order.orderNote) {
    lines.push(`Order Note: ${order.orderNote}`);
  }
  if (order.refundedAmount > 0) {
    lines.push(`Refunded:        ${formatCurrency(order.refundedAmount, sym)}`);
  }
  lines.push('----------------------------------------');
  if (store.receiptFooter) lines.push(store.receiptFooter);
  lines.push('========================================');
  return lines.join('\n');
}

export function downloadReceiptText(order: OrderRecord, store: StoreProfile): void {
  const content = buildReceiptPlainText(order, store);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${order.orderNumber.toLowerCase()}-receipt.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
