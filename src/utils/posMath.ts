import type {
  CatalogItem,
  DiscountType,
  OrderRecord,
  OrderStatus,
  PaymentAllocation,
  RegisterShift,
  StaffRole,
  TicketLineItem,
} from '../types/pos';

export function roundCents(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatCurrency(amount: number, symbol = '$'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safe);
  const formatted = abs.toFixed(2);
  return safe < 0 ? `-${symbol}${formatted}` : `${symbol}${formatted}`;
}

export interface TicketCalculation {
  itemCount: number;
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  total: number;
}

export function calculateTicketTotals(
  items: TicketLineItem[],
  discountType: DiscountType,
  discountValue: number,
  taxRate: number,
): TicketCalculation {
  const safeTaxRate = Math.max(0, Math.min(0.5, Number.isFinite(taxRate) ? taxRate : 0));
  let itemCount = 0;
  let rawSubtotal = 0;

  for (const item of items) {
    const qty = Math.max(0, Math.floor(item.qty));
    const unitPrice = Math.max(0, Number.isFinite(item.unitPrice) ? item.unitPrice : 0);
    itemCount += qty;
    rawSubtotal += unitPrice * qty;
  }

  const subtotal = roundCents(rawSubtotal);
  const safeDiscountVal = Math.max(0, Number.isFinite(discountValue) ? discountValue : 0);

  let discountAmount = 0;
  if (discountType === 'percent') {
    const pct = Math.min(100, safeDiscountVal);
    discountAmount = roundCents((subtotal * pct) / 100);
  } else {
    discountAmount = roundCents(Math.min(subtotal, safeDiscountVal));
  }

  const taxableAmount = roundCents(Math.max(0, subtotal - discountAmount));
  const taxAmount = roundCents(taxableAmount * safeTaxRate);
  const total = roundCents(taxableAmount + taxAmount);

  return {
    itemCount,
    subtotal,
    discountAmount,
    taxableAmount,
    taxAmount,
    total,
  };
}

export interface CashTenderResult {
  changeDue: number;
  remainingDue: number;
  isCovered: boolean;
}

export function calculateCashChange(amountDue: number, cashTendered: number): CashTenderResult {
  const due = roundCents(Math.max(0, amountDue));
  const tendered = roundCents(Math.max(0, cashTendered));
  if (tendered >= due) {
    return {
      changeDue: roundCents(tendered - due),
      remainingDue: 0,
      isCovered: true,
    };
  }
  return {
    changeDue: 0,
    remainingDue: roundCents(due - tendered),
    isCovered: false,
  };
}

export function validatePaymentAllocations(
  allocations: PaymentAllocation[],
  totalDue: number,
): { valid: boolean; totalPaid: number; totalChange: number; error?: string } {
  if (allocations.length === 0) {
    return { valid: false, totalPaid: 0, totalChange: 0, error: 'Add at least one payment method.' };
  }
  if (allocations.length > 4) {
    return { valid: false, totalPaid: 0, totalChange: 0, error: 'Maximum of 4 split payments allowed.' };
  }

  let totalAllocated = 0;
  let totalChange = 0;

  for (const alloc of allocations) {
    if (!Number.isFinite(alloc.amount) || alloc.amount <= 0) {
      return { valid: false, totalPaid: 0, totalChange: 0, error: 'All payment amounts must be greater than zero.' };
    }
    if (alloc.method === 'cash' && alloc.tendered < alloc.amount - 0.001) {
      return { valid: false, totalPaid: 0, totalChange: 0, error: 'Cash tendered cannot be less than cash allocated.' };
    }
    totalAllocated = roundCents(totalAllocated + alloc.amount);
    totalChange = roundCents(totalChange + (alloc.change || 0));
  }

  const due = roundCents(Math.max(0, totalDue));
  if (totalAllocated + 0.005 < due) {
    return {
      valid: false,
      totalPaid: totalAllocated,
      totalChange,
      error: `Remaining balance of ${formatCurrency(roundCents(due - totalAllocated))} must be covered.`,
    };
  }

  return { valid: true, totalPaid: totalAllocated, totalChange };
}

export interface ShiftCloseSummary {
  openingCash: number;
  cashSalesTotal: number;
  cardSalesTotal: number;
  ewalletSalesTotal: number;
  grossSales: number;
  refundsTotal: number;
  netSales: number;
  expectedCash: number;
  countedCash: number;
  variance: number;
  orderCount: number;
  refundCount: number;
  voidCount: number;
}

export function calculateShiftCloseSummary(shift: RegisterShift, countedCash: number): ShiftCloseSummary {
  const safeCounted = roundCents(Math.max(0, Number.isFinite(countedCash) ? countedCash : 0));
  const grossSales = roundCents(shift.cashSalesTotal + shift.cardSalesTotal + shift.ewalletSalesTotal);
  const netSales = roundCents(Math.max(0, grossSales - shift.refundsTotal));
  const expectedCash = roundCents(shift.expectedCash);
  const variance = roundCents(safeCounted - expectedCash);

  return {
    openingCash: roundCents(shift.openingCash),
    cashSalesTotal: roundCents(shift.cashSalesTotal),
    cardSalesTotal: roundCents(shift.cardSalesTotal),
    ewalletSalesTotal: roundCents(shift.ewalletSalesTotal),
    grossSales,
    refundsTotal: roundCents(shift.refundsTotal),
    netSales,
    expectedCash,
    countedCash: safeCounted,
    variance,
    orderCount: shift.orderCount,
    refundCount: shift.refundCount,
    voidCount: shift.voidCount,
  };
}

export function calculateRefundOutcome(
  order: OrderRecord,
  requestedRefundAmount: number,
  isVoid: boolean,
): { valid: boolean; newRefundedAmount: number; nextStatus: OrderStatus; error?: string } {
  if (order.status === 'refunded' || order.status === 'voided') {
    return {
      valid: false,
      newRefundedAmount: order.refundedAmount,
      nextStatus: order.status,
      error: 'This order is already fully closed for refunds.',
    };
  }

  if (isVoid) {
    return {
      valid: true,
      newRefundedAmount: roundCents(order.total),
      nextStatus: 'voided',
    };
  }

  const maxRefundable = roundCents(Math.max(0, order.total - order.refundedAmount));
  const amount = roundCents(requestedRefundAmount);

  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      valid: false,
      newRefundedAmount: order.refundedAmount,
      nextStatus: order.status,
      error: 'Enter a refund amount greater than zero.',
    };
  }

  if (amount > maxRefundable + 0.005) {
    return {
      valid: false,
      newRefundedAmount: order.refundedAmount,
      nextStatus: order.status,
      error: `Refund cannot exceed remaining balance of ${formatCurrency(maxRefundable)}.`,
    };
  }

  const newRefundedAmount = roundCents(Math.min(order.total, order.refundedAmount + amount));
  const nextStatus: OrderStatus =
    newRefundedAmount >= roundCents(order.total - 0.005) ? 'refunded' : 'partially_refunded';

  return {
    valid: true,
    newRefundedAmount,
    nextStatus,
  };
}

export function requiresManagerPinForRefundOrVoid(role: StaffRole): boolean {
  return role !== 'manager';
}

export function filterCatalogItems(
  items: CatalogItem[],
  category: string,
  searchQuery: string,
): CatalogItem[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();
  return items.filter((item) => {
    if (!item.active) return false;
    if (category === 'Favorites' && !item.favorite) return false;
    if (category !== 'All' && category !== 'Favorites' && item.category !== category) return false;
    if (!normalizedQuery) return true;
    return (
      item.name.toLowerCase().includes(normalizedQuery) ||
      item.sku.toLowerCase().includes(normalizedQuery) ||
      item.barcode.toLowerCase().includes(normalizedQuery) ||
      item.description.toLowerCase().includes(normalizedQuery) ||
      item.category.toLowerCase().includes(normalizedQuery)
    );
  });
}

export function findExactBarcodeOrSkuMatch(items: CatalogItem[], code: string): CatalogItem | undefined {
  const normalized = code.trim().toLowerCase();
  if (!normalized) return undefined;
  return items.find(
    (item) =>
      item.active &&
      (item.barcode.toLowerCase() === normalized || item.sku.toLowerCase() === normalized),
  );
}
