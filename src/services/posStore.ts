import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';

function forwardSnapshotError(
  error: unknown,
  operationType: OperationType,
  path: string,
  onError?: (err: Error) => void,
): void {
  try {
    handleFirestoreError(error, operationType, path);
  } catch (formatted) {
    if (onError && formatted instanceof Error) {
      onError(formatted);
      return;
    }
    throw formatted;
  }
}
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  CatalogItem,
  OrderRecord,
  OrderStatus,
  RegisterShift,
  StaffMember,
  StoreProfile,
} from '../types/pos';
import { roundCents } from '../utils/posMath';
import {
  createDefaultStoreProfile,
  createSeedCatalog,
  createSeedStaff,
} from '../utils/seedData';

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function clampString(val: string, max: number): string {
  return (val || '').trim().slice(0, max);
}

function clampNum(val: number, min: number, max: number): number {
  const safe = Number.isFinite(val) ? val : min;
  return Math.max(min, Math.min(max, safe));
}

export async function ensureStoreInitialized(
  ownerId: string,
  initialStoreName?: string,
): Promise<void> {
  const storePath = `stores/${ownerId}`;
  const storeRef = doc(db, 'stores', ownerId);

  try {
    const snap = await getDoc(storeRef);
    if (snap.exists()) {
      const data = snap.data();
      if (data?.seeded) return;
    }

    const defaults = createDefaultStoreProfile(ownerId);
    const chosenName = clampString(initialStoreName || '', 80) || defaults.storeName;

    if (!snap.exists()) {
      await setDoc(storeRef, {
        ownerId,
        storeName: chosenName,
        registerName: defaults.registerName,
        taxRate: defaults.taxRate,
        currencySymbol: defaults.currencySymbol,
        receiptHeader: defaults.receiptHeader,
        receiptFooter: defaults.receiptFooter,
        autoPrintReceipt: defaults.autoPrintReceipt,
        printerPaperWidth: defaults.printerPaperWidth,
        seeded: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const batch = writeBatch(db);
    batch.update(storeRef, {
      seeded: true,
      updatedAt: serverTimestamp(),
    });

    for (const staff of createSeedStaff(ownerId)) {
      const staffRef = doc(db, 'stores', ownerId, 'staff', staff.id);
      batch.set(staffRef, {
        ownerId,
        name: staff.name,
        badgeCode: staff.badgeCode,
        pin: staff.pin,
        role: staff.role,
        active: staff.active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const item of createSeedCatalog(ownerId)) {
      const itemRef = doc(db, 'stores', ownerId, 'catalog', item.id);
      batch.set(itemRef, {
        ownerId,
        sku: item.sku,
        barcode: item.barcode,
        name: item.name,
        category: item.category,
        description: item.description,
        price: item.price,
        stock: item.stock,
        rating: item.rating,
        imageKey: item.imageKey,
        favorite: item.favorite,
        active: item.active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, storePath);
  }
}

export function subscribeStoreProfile(
  ownerId: string,
  onData: (profile: StoreProfile | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = `stores/${ownerId}`;
  return onSnapshot(
    doc(db, 'stores', ownerId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        id: snap.id,
        ownerId: String(d.ownerId),
        storeName: String(d.storeName),
        registerName: String(d.registerName),
        taxRate: Number(d.taxRate ?? 0.0825),
        currencySymbol: String(d.currencySymbol ?? '$'),
        receiptHeader: String(d.receiptHeader ?? ''),
        receiptFooter: String(d.receiptFooter ?? ''),
        autoPrintReceipt: Boolean(d.autoPrintReceipt),
        printerPaperWidth: d.printerPaperWidth === '58mm' ? '58mm' : '80mm',
        seeded: Boolean(d.seeded),
        createdAt: toIsoString(d.createdAt),
        updatedAt: toIsoString(d.updatedAt),
      });
    },
    (error) => forwardSnapshotError(error, OperationType.GET, path, onError),
  );
}

export function subscribeStaff(
  ownerId: string,
  onData: (staff: StaffMember[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = `stores/${ownerId}/staff`;
  const q = query(
    collection(db, 'stores', ownerId, 'staff'),
    where('ownerId', '==', ownerId),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            ownerId: String(v.ownerId),
            name: String(v.name),
            badgeCode: String(v.badgeCode),
            pin: String(v.pin),
            role: v.role === 'manager' ? 'manager' : 'cashier',
            active: Boolean(v.active),
            createdAt: toIsoString(v.createdAt),
            updatedAt: toIsoString(v.updatedAt),
          };
        }),
      );
    },
    (error) => forwardSnapshotError(error, OperationType.LIST, path, onError),
  );
}

export function subscribeCatalog(
  ownerId: string,
  onData: (items: CatalogItem[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = `stores/${ownerId}/catalog`;
  const q = query(
    collection(db, 'stores', ownerId, 'catalog'),
    where('ownerId', '==', ownerId),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const v = d.data();
        return {
          id: d.id,
          ownerId: String(v.ownerId),
          sku: String(v.sku),
          barcode: String(v.barcode),
          name: String(v.name),
          category: String(v.category),
          description: String(v.description ?? ''),
          price: Number(v.price ?? 0),
          stock: Number(v.stock ?? 0),
          rating: Number(v.rating ?? 5),
          imageKey: String(v.imageKey ?? 'pizza'),
          favorite: Boolean(v.favorite),
          active: Boolean(v.active),
          createdAt: toIsoString(v.createdAt),
          updatedAt: toIsoString(v.updatedAt),
        };
      });
      list.sort((a, b) => a.sku.localeCompare(b.sku));
      onData(list);
    },
    (error) => forwardSnapshotError(error, OperationType.LIST, path, onError),
  );
}

export function subscribeShifts(
  ownerId: string,
  onData: (shifts: RegisterShift[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = `stores/${ownerId}/shifts`;
  const q = query(
    collection(db, 'stores', ownerId, 'shifts'),
    where('ownerId', '==', ownerId),
    limit(200),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: RegisterShift[] = snap.docs.map((d) => {
        const v = d.data();
        return {
          id: d.id,
          ownerId: String(v.ownerId),
          registerId: String(v.registerId),
          cashierId: String(v.cashierId),
          cashierName: String(v.cashierName),
          status: v.status === 'closed' ? 'closed' : 'open',
          openingCash: Number(v.openingCash ?? 0),
          expectedCash: Number(v.expectedCash ?? 0),
          countedCash: Number(v.countedCash ?? 0),
          cashSalesTotal: Number(v.cashSalesTotal ?? 0),
          cardSalesTotal: Number(v.cardSalesTotal ?? 0),
          ewalletSalesTotal: Number(v.ewalletSalesTotal ?? 0),
          refundsTotal: Number(v.refundsTotal ?? 0),
          voidCount: Number(v.voidCount ?? 0),
          refundCount: Number(v.refundCount ?? 0),
          orderCount: Number(v.orderCount ?? 0),
          closeNotes: String(v.closeNotes ?? ''),
          openedAt: toIsoString(v.openedAt),
          closedAt: v.closedAt ? toIsoString(v.closedAt) : undefined,
          updatedAt: toIsoString(v.updatedAt),
        };
      });
      list.sort((a, b) => b.openedAt.localeCompare(a.openedAt));
      onData(list);
    },
    (error) => forwardSnapshotError(error, OperationType.LIST, path, onError),
  );
}

export function subscribeOrders(
  ownerId: string,
  onData: (orders: OrderRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = `stores/${ownerId}/orders`;
  const q = query(
    collection(db, 'stores', ownerId, 'orders'),
    where('ownerId', '==', ownerId),
    limit(500),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: OrderRecord[] = snap.docs.map((d) => {
        const v = d.data();
        return {
          id: d.id,
          ownerId: String(v.ownerId),
          shiftId: String(v.shiftId),
          orderNumber: String(v.orderNumber),
          cashierId: String(v.cashierId),
          cashierName: String(v.cashierName),
          fulfillmentType: v.fulfillmentType,
          status: v.status as OrderStatus,
          items: Array.isArray(v.items) ? v.items : [],
          subtotal: Number(v.subtotal ?? 0),
          discountType: v.discountType === 'percent' ? 'percent' : 'amount',
          discountValue: Number(v.discountValue ?? 0),
          discountAmount: Number(v.discountAmount ?? 0),
          taxRate: Number(v.taxRate ?? 0),
          taxAmount: Number(v.taxAmount ?? 0),
          total: Number(v.total ?? 0),
          refundedAmount: Number(v.refundedAmount ?? 0),
          payments: Array.isArray(v.payments) ? v.payments : [],
          orderNote: String(v.orderNote ?? ''),
          customerEmail: String(v.customerEmail ?? ''),
          refundReason: String(v.refundReason ?? ''),
          approvedBy: String(v.approvedBy ?? ''),
          createdAt: toIsoString(v.createdAt),
          updatedAt: toIsoString(v.updatedAt),
        };
      });
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (error) => forwardSnapshotError(error, OperationType.LIST, path, onError),
  );
}

export async function openRegisterShiftInFirestore(
  ownerId: string,
  shiftId: string,
  registerId: string,
  cashier: StaffMember,
  openingCash: number,
): Promise<void> {
  const path = `stores/${ownerId}/shifts/${shiftId}`;
  const cleanOpening = roundCents(clampNum(openingCash, 0, 1000000));
  try {
    await setDoc(doc(db, 'stores', ownerId, 'shifts', shiftId), {
      ownerId,
      registerId: clampString(registerId || 'Register 01', 32),
      cashierId: clampString(cashier.id, 64),
      cashierName: clampString(cashier.name, 60),
      status: 'open',
      openingCash: cleanOpening,
      expectedCash: cleanOpening,
      countedCash: 0,
      cashSalesTotal: 0,
      cardSalesTotal: 0,
      ewalletSalesTotal: 0,
      refundsTotal: 0,
      voidCount: 0,
      refundCount: 0,
      orderCount: 0,
      closeNotes: '',
      openedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function switchShiftCashierInFirestore(
  ownerId: string,
  shiftId: string,
  cashier: StaffMember,
): Promise<void> {
  const path = `stores/${ownerId}/shifts/${shiftId}`;
  try {
    await updateDoc(doc(db, 'stores', ownerId, 'shifts', shiftId), {
      cashierId: clampString(cashier.id, 64),
      cashierName: clampString(cashier.name, 60),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function closeRegisterShiftInFirestore(
  ownerId: string,
  shiftId: string,
  countedCash: number,
  closeNotes: string,
): Promise<void> {
  const path = `stores/${ownerId}/shifts/${shiftId}`;
  try {
    await updateDoc(doc(db, 'stores', ownerId, 'shifts', shiftId), {
      status: 'closed',
      countedCash: roundCents(clampNum(countedCash, 0, 10000000)),
      closeNotes: clampString(closeNotes, 300),
      closedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function completeOrderInFirestore(
  ownerId: string,
  order: OrderRecord,
  activeShift: RegisterShift,
  catalogItems: CatalogItem[],
): Promise<void> {
  const orderPath = `stores/${ownerId}/orders/${order.id}`;
  try {
    const batch = writeBatch(db);
    const orderRef = doc(db, 'stores', ownerId, 'orders', order.id);

    batch.set(orderRef, {
      ownerId,
      shiftId: clampString(order.shiftId, 64),
      orderNumber: clampString(order.orderNumber, 32),
      cashierId: clampString(order.cashierId, 64),
      cashierName: clampString(order.cashierName, 60),
      fulfillmentType: order.fulfillmentType,
      status: 'completed',
      items: order.items.slice(0, 50),
      subtotal: roundCents(clampNum(order.subtotal, 0, 10000000)),
      discountType: order.discountType,
      discountValue: roundCents(clampNum(order.discountValue, 0, 1000000)),
      discountAmount: roundCents(clampNum(order.discountAmount, 0, 10000000)),
      taxRate: clampNum(order.taxRate, 0, 0.5),
      taxAmount: roundCents(clampNum(order.taxAmount, 0, 10000000)),
      total: roundCents(clampNum(order.total, 0, 10000000)),
      refundedAmount: 0,
      payments: order.payments.slice(0, 4),
      orderNote: clampString(order.orderNote, 240),
      customerEmail: clampString(order.customerEmail, 120),
      refundReason: '',
      approvedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    let cashDelta = 0;
    let cardDelta = 0;
    let ewalletDelta = 0;
    for (const p of order.payments) {
      if (p.method === 'cash') cashDelta = roundCents(cashDelta + p.amount);
      if (p.method === 'card') cardDelta = roundCents(cardDelta + p.amount);
      if (p.method === 'ewallet') ewalletDelta = roundCents(ewalletDelta + p.amount);
    }

    const shiftRef = doc(db, 'stores', ownerId, 'shifts', activeShift.id);
    batch.update(shiftRef, {
      cashSalesTotal: roundCents(activeShift.cashSalesTotal + cashDelta),
      cardSalesTotal: roundCents(activeShift.cardSalesTotal + cardDelta),
      ewalletSalesTotal: roundCents(activeShift.ewalletSalesTotal + ewalletDelta),
      expectedCash: roundCents(activeShift.expectedCash + cashDelta),
      orderCount: activeShift.orderCount + 1,
      updatedAt: serverTimestamp(),
    });

    for (const line of order.items) {
      const cat = catalogItems.find((c) => c.id === line.itemId);
      if (cat) {
        const nextStock = Math.max(0, cat.stock - line.qty);
        batch.update(doc(db, 'stores', ownerId, 'catalog', cat.id), {
          stock: nextStock,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, orderPath);
  }
}

export async function updateOrderReceiptEmailInFirestore(
  ownerId: string,
  orderId: string,
  email: string,
): Promise<void> {
  const path = `stores/${ownerId}/orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'stores', ownerId, 'orders', orderId), {
      customerEmail: clampString(email, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function processRefundOrVoidInFirestore(
  ownerId: string,
  order: OrderRecord,
  newRefundedAmount: number,
  nextStatus: OrderStatus,
  refundReason: string,
  approvedBy: string,
  refundDelta: number,
  isVoid: boolean,
  activeShift: RegisterShift | undefined,
): Promise<void> {
  const path = `stores/${ownerId}/orders/${order.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'stores', ownerId, 'orders', order.id), {
      status: nextStatus,
      refundedAmount: roundCents(clampNum(newRefundedAmount, 0, order.total)),
      refundReason: clampString(refundReason, 240),
      approvedBy: clampString(approvedBy, 60),
      updatedAt: serverTimestamp(),
    });

    if (activeShift && activeShift.status === 'open') {
      const hadCashPayment = order.payments.some((p) => p.method === 'cash');
      const cashDrawerDelta = hadCashPayment ? refundDelta : 0;
      batch.update(doc(db, 'stores', ownerId, 'shifts', activeShift.id), {
        refundsTotal: roundCents(activeShift.refundsTotal + refundDelta),
        expectedCash: roundCents(Math.max(0, activeShift.expectedCash - cashDrawerDelta)),
        refundCount: isVoid ? activeShift.refundCount : activeShift.refundCount + 1,
        voidCount: isVoid ? activeShift.voidCount + 1 : activeShift.voidCount,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleFavoriteItemInFirestore(
  ownerId: string,
  itemId: string,
  favorite: boolean,
): Promise<void> {
  const path = `stores/${ownerId}/catalog/${itemId}`;
  try {
    await updateDoc(doc(db, 'stores', ownerId, 'catalog', itemId), {
      favorite,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCatalogItemInFirestore(
  ownerId: string,
  item: CatalogItem,
  isNew: boolean,
): Promise<void> {
  const path = `stores/${ownerId}/catalog/${item.id}`;
  const ref = doc(db, 'stores', ownerId, 'catalog', item.id);
  try {
    const payload = {
      sku: clampString(item.sku, 32),
      barcode: clampString(item.barcode, 40),
      name: clampString(item.name, 80),
      category: clampString(item.category, 40),
      description: clampString(item.description, 200),
      price: roundCents(clampNum(item.price, 0, 100000)),
      stock: Math.floor(clampNum(item.stock, 0, 1000000)),
      rating: clampNum(item.rating, 0, 5),
      imageKey: clampString(item.imageKey, 120),
      favorite: Boolean(item.favorite),
      active: Boolean(item.active),
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(ref, {
        ownerId,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCatalogItemInFirestore(
  ownerId: string,
  itemId: string,
): Promise<void> {
  const path = `stores/${ownerId}/catalog/${itemId}`;
  try {
    await deleteDoc(doc(db, 'stores', ownerId, 'catalog', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveStoreSettingsInFirestore(
  ownerId: string,
  updates: Partial<StoreProfile>,
): Promise<void> {
  const path = `stores/${ownerId}`;
  try {
    await updateDoc(doc(db, 'stores', ownerId), {
      storeName: clampString(updates.storeName || 'VENDLY Store', 80),
      registerName: clampString(updates.registerName || 'Register 01', 40),
      taxRate: clampNum(updates.taxRate ?? 0.0825, 0, 0.5),
      currencySymbol: clampString(updates.currencySymbol || '$', 5),
      receiptHeader: clampString(updates.receiptHeader || '', 120),
      receiptFooter: clampString(updates.receiptFooter || '', 160),
      autoPrintReceipt: Boolean(updates.autoPrintReceipt),
      printerPaperWidth: updates.printerPaperWidth === '58mm' ? '58mm' : '80mm',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveStaffMemberInFirestore(
  ownerId: string,
  member: StaffMember,
  isNew: boolean,
): Promise<void> {
  const path = `stores/${ownerId}/staff/${member.id}`;
  const ref = doc(db, 'stores', ownerId, 'staff', member.id);
  const cleanPin = (member.pin || '0000').replace(/\D/g, '').slice(0, 6).padEnd(4, '0');
  try {
    const payload = {
      name: clampString(member.name, 60),
      badgeCode: clampString(member.badgeCode, 20),
      pin: cleanPin,
      role: member.role === 'manager' ? 'manager' : 'cashier',
      active: Boolean(member.active),
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(ref, {
        ownerId,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}
