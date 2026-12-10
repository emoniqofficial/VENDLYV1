import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCashChange,
  calculateRefundOutcome,
  calculateShiftCloseSummary,
  calculateTicketTotals,
  filterCatalogItems,
  findExactBarcodeOrSkuMatch,
  requiresManagerPinForRefundOrVoid,
  validatePaymentAllocations,
} from './posMath';
import type { CatalogItem, OrderRecord, RegisterShift, TicketLineItem } from '../types/pos';

const sampleLines: TicketLineItem[] = [
  {
    itemId: 'item-1',
    sku: 'SKU-101',
    name: 'Onion Pizza',
    category: 'Pizza',
    imageKey: 'pizza',
    unitPrice: 24.0,
    qty: 2,
    variantLabel: 'Regular',
    note: '',
  },
  {
    itemId: 'item-2',
    sku: 'SKU-102',
    name: 'Chicken Noodle Soup',
    category: 'Noodle',
    imageKey: 'noodle',
    unitPrice: 15.5,
    qty: 1,
    variantLabel: 'Bowl',
    note: '',
  },
];

test('calculateTicketTotals computes subtotal, percent discount, tax, and total accurately', () => {
  const totals = calculateTicketTotals(sampleLines, 'percent', 10, 0.08);
  assert.equal(totals.itemCount, 3);
  assert.equal(totals.subtotal, 63.5);
  assert.equal(totals.discountAmount, 6.35);
  assert.equal(totals.taxableAmount, 57.15);
  assert.equal(totals.taxAmount, 4.57);
  assert.equal(totals.total, 61.72);
});

test('calculateTicketTotals caps dollar discount at subtotal', () => {
  const totals = calculateTicketTotals(sampleLines, 'amount', 200, 0.08);
  assert.equal(totals.discountAmount, 63.5);
  assert.equal(totals.taxableAmount, 0);
  assert.equal(totals.taxAmount, 0);
  assert.equal(totals.total, 0);
});

test('calculateCashChange computes exact change due and underpayment', () => {
  const exact = calculateCashChange(42.35, 50);
  assert.equal(exact.isCovered, true);
  assert.equal(exact.changeDue, 7.65);
  assert.equal(exact.remainingDue, 0);

  const short = calculateCashChange(42.35, 40);
  assert.equal(short.isCovered, false);
  assert.equal(short.changeDue, 0);
  assert.equal(short.remainingDue, 2.35);
});

test('validatePaymentAllocations supports split payments and rejects incomplete tenders', () => {
  const splitValid = validatePaymentAllocations(
    [
      { method: 'cash', amount: 30, tendered: 40, change: 10 },
      { method: 'card', amount: 31.72, tendered: 31.72, change: 0 },
    ],
    61.72,
  );
  assert.equal(splitValid.valid, true);
  assert.equal(splitValid.totalPaid, 61.72);
  assert.equal(splitValid.totalChange, 10);

  const splitShort = validatePaymentAllocations(
    [{ method: 'cash', amount: 20, tendered: 20, change: 0 }],
    61.72,
  );
  assert.equal(splitShort.valid, false);
});

test('calculateShiftCloseSummary calculates variance accurately', () => {
  const shift: RegisterShift = {
    id: 'shift-1',
    ownerId: 'owner-1',
    registerId: 'Register 1',
    cashierId: 'cashier-1',
    cashierName: 'Maya Lin',
    status: 'open',
    openingCash: 200,
    expectedCash: 345.5,
    countedCash: 0,
    cashSalesTotal: 145.5,
    cardSalesTotal: 220,
    ewalletSalesTotal: 80,
    refundsTotal: 15,
    voidCount: 1,
    refundCount: 1,
    orderCount: 12,
    closeNotes: '',
    openedAt: '2026-12-10T08:00:00Z',
    updatedAt: '2026-12-10T16:00:00Z',
  };

  const summary = calculateShiftCloseSummary(shift, 343.0);
  assert.equal(summary.grossSales, 445.5);
  assert.equal(summary.netSales, 430.5);
  assert.equal(summary.variance, -2.5);
});

test('calculateRefundOutcome handles partial, full, void, and manager approval gate', () => {
  const order: OrderRecord = {
    id: 'ord-1',
    ownerId: 'owner-1',
    shiftId: 'shift-1',
    orderNumber: 'ORD-1001',
    cashierId: 'c1',
    cashierName: 'Maya Lin',
    fulfillmentType: 'dine_in',
    status: 'completed',
    items: sampleLines,
    subtotal: 63.5,
    discountType: 'amount',
    discountValue: 0,
    discountAmount: 0,
    taxRate: 0.08,
    taxAmount: 5.08,
    total: 68.58,
    refundedAmount: 0,
    payments: [{ method: 'card', amount: 68.58, tendered: 68.58, change: 0 }],
    orderNote: '',
    customerEmail: '',
    refundReason: '',
    approvedBy: '',
    createdAt: '2026-12-10T10:00:00Z',
    updatedAt: '2026-12-10T10:00:00Z',
  };

  const partial = calculateRefundOutcome(order, 20, false);
  assert.equal(partial.valid, true);
  assert.equal(partial.nextStatus, 'partially_refunded');
  assert.equal(partial.newRefundedAmount, 20);

  const full = calculateRefundOutcome({ ...order, status: 'partially_refunded', refundedAmount: 20 }, 48.58, false);
  assert.equal(full.valid, true);
  assert.equal(full.nextStatus, 'refunded');
  assert.equal(full.newRefundedAmount, 68.58);

  const over = calculateRefundOutcome(order, 75, false);
  assert.equal(over.valid, false);

  assert.equal(requiresManagerPinForRefundOrVoid('cashier'), true);
  assert.equal(requiresManagerPinForRefundOrVoid('manager'), false);
});

test('filterCatalogItems and findExactBarcodeOrSkuMatch filter and resolve barcodes', () => {
  const catalog: CatalogItem[] = [
    {
      id: 'c1',
      ownerId: 'o1',
      sku: 'SKU-101',
      barcode: '890101001',
      name: 'Onion Pizza',
      category: 'Pizza',
      description: 'Caramelized onion & mozzarella',
      price: 24,
      stock: 18,
      rating: 5,
      imageKey: 'pizza',
      favorite: true,
      active: true,
    },
    {
      id: 'c2',
      ownerId: 'o1',
      sku: 'SKU-202',
      barcode: '890101002',
      name: 'Garden Salad',
      category: 'Salads',
      description: 'Fresh greens',
      price: 15,
      stock: 12,
      rating: 4.9,
      imageKey: 'salad',
      favorite: false,
      active: true,
    },
  ];

  assert.equal(filterCatalogItems(catalog, 'Pizza', '').length, 1);
  assert.equal(filterCatalogItems(catalog, 'All', '890101002')[0].id, 'c2');
  assert.equal(findExactBarcodeOrSkuMatch(catalog, 'sku-101')?.id, 'c1');
  assert.equal(findExactBarcodeOrSkuMatch(catalog, '890101002')?.id, 'c2');
});
