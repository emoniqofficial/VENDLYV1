export type StaffRole = 'cashier' | 'manager';

export type FulfillmentType = 'dine_in' | 'pick_up' | 'delivery';

export type PaymentMethod = 'cash' | 'card' | 'ewallet';

export type OrderStatus = 'completed' | 'partially_refunded' | 'refunded' | 'voided';

export type DiscountType = 'amount' | 'percent';

export type ShiftStatus = 'open' | 'closed';

export type ActiveNavView = 'register' | 'shift' | 'orders' | 'catalog' | 'settings';

export interface StoreProfile {
  id: string;
  ownerId: string;
  storeName: string;
  registerName: string;
  taxRate: number;
  currencySymbol: string;
  receiptHeader: string;
  receiptFooter: string;
  autoPrintReceipt: boolean;
  printerPaperWidth: '80mm' | '58mm';
  seeded: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface StaffMember {
  id: string;
  ownerId: string;
  name: string;
  badgeCode: string;
  pin: string;
  role: StaffRole;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CatalogItem {
  id: string;
  ownerId: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  description: string;
  price: number;
  stock: number;
  rating: number;
  imageKey: string;
  favorite: boolean;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface TicketLineItem {
  itemId: string;
  sku: string;
  name: string;
  category: string;
  imageKey: string;
  unitPrice: number;
  qty: number;
  variantLabel: string;
  note: string;
}

export interface PaymentAllocation {
  method: PaymentMethod;
  amount: number;
  tendered: number;
  change: number;
  reference?: string;
}

export interface RegisterShift {
  id: string;
  ownerId: string;
  registerId: string;
  cashierId: string;
  cashierName: string;
  status: ShiftStatus;
  openingCash: number;
  expectedCash: number;
  countedCash: number;
  cashSalesTotal: number;
  cardSalesTotal: number;
  ewalletSalesTotal: number;
  refundsTotal: number;
  voidCount: number;
  refundCount: number;
  orderCount: number;
  closeNotes: string;
  openedAt: string;
  closedAt?: string;
  updatedAt: string;
}

export interface OrderRecord {
  id: string;
  ownerId: string;
  shiftId: string;
  orderNumber: string;
  cashierId: string;
  cashierName: string;
  fulfillmentType: FulfillmentType;
  status: OrderStatus;
  items: TicketLineItem[];
  subtotal: number;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  refundedAmount: number;
  payments: PaymentAllocation[];
  orderNote: string;
  customerEmail: string;
  refundReason: string;
  approvedBy: string;
  createdAt: string;
  updatedAt: string;
}
