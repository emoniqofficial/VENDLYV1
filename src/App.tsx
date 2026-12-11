import { useEffect, useMemo, useRef, useState } from 'react';
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateEmail,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import {
  closeRegisterShiftInFirestore,
  completeOrderInFirestore,
  deleteCatalogItemInFirestore,
  ensureStoreInitialized,
  openRegisterShiftInFirestore,
  processRefundOrVoidInFirestore,
  saveCatalogItemInFirestore,
  saveStaffMemberInFirestore,
  saveStoreSettingsInFirestore,
  subscribeCatalog,
  subscribeOrders,
  subscribeShifts,
  subscribeStaff,
  subscribeStoreProfile,
  switchShiftCashierInFirestore,
  toggleFavoriteItemInFirestore,
  updateOrderReceiptEmailInFirestore,
} from './services/posStore';
import type {
  ActiveNavView,
  CatalogItem,
  DiscountType,
  FulfillmentType,
  OrderRecord,
  PaymentAllocation,
  PaymentMethod,
  RegisterShift,
  StaffMember,
  StoreProfile,
  TicketLineItem,
} from './types/pos';
import {
  calculateRefundOutcome,
  calculateTicketTotals,
  roundCents,
} from './utils/posMath';
import {
  createDefaultDemoShift,
  createDefaultStoreProfile,
  createSeedCatalog,
  createSeedDemoOrders,
  createSeedStaff,
} from './utils/seedData';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SidebarNav } from './components/SidebarNav';
import { CashierShiftGate, StoreSignInScreen } from './components/AuthAndShiftGate';
import { RegisterWorkspace } from './components/RegisterWorkspace';
import { PaymentReceiptModal } from './components/PaymentReceiptModal';
import { OrdersRefundsView } from './components/OrdersRefundsView';
import { ShiftSummaryView } from './components/ShiftSummaryView';
import { CatalogView } from './components/CatalogView';
import { SettingsView } from './components/SettingsView';

const DEMO_STORAGE_KEY = 'vendly_demo_workspace_v1';

interface DemoState {
  store: StoreProfile;
  staff: StaffMember[];
  catalog: CatalogItem[];
  shifts: RegisterShift[];
  orders: OrderRecord[];
}

function loadOrCreateDemoState(): DemoState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoState;
      if (parsed?.store && Array.isArray(parsed.catalog) && Array.isArray(parsed.shifts)) {
        return parsed;
      }
    }
  } catch {
    // fall back to fresh seed
  }
  const ownerId = 'demo_store';
  const shift = createDefaultDemoShift(ownerId);
  return {
    store: createDefaultStoreProfile(ownerId),
    staff: createSeedStaff(ownerId),
    catalog: createSeedCatalog(ownerId),
    shifts: [shift],
    orders: createSeedDemoOrders(ownerId, shift.id),
  };
}

function VendlyTerminal() {
  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(autostart);
  const pendingStoreNameRef = useRef<string>('');

  // Cloud Firestore state
  const [cloudStore, setCloudStore] = useState<StoreProfile | null>(null);
  const [cloudStaff, setCloudStaff] = useState<StaffMember[]>([]);
  const [cloudCatalog, setCloudCatalog] = useState<CatalogItem[]>([]);
  const [cloudShifts, setCloudShifts] = useState<RegisterShift[]>([]);
  const [cloudOrders, setCloudOrders] = useState<OrderRecord[]>([]);
  const [cloudBooting, setCloudBooting] = useState(false);
  const [cloudRetryNonce, setCloudRetryNonce] = useState(0);

  const formatCloudError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    try {
      const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
      if (parsed?.error) {
        return `${parsed.error} (${parsed.operationType || 'read/write'} at ${parsed.path || 'Firestore'})`;
      }
    } catch {
      // plain string error
    }
    return raw || 'Unable to connect to Firestore store.';
  };

  // Local Demo state
  const [demoState, setDemoState] = useState<DemoState>(() => loadOrCreateDemoState());

  useEffect(() => {
    if (isDemoMode) {
      try {
        localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(demoState));
      } catch {
        // ignore storage quota errors
      }
    }
  }, [demoState, isDemoMode]);

  // Subscribe to Firebase Auth
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAccountEmail(user?.email ?? null);
      setAuthReady(true);
      if (user) {
        setIsDemoMode(false);
      }
    });
    return unsub;
  }, []);

  // Initialize store & subscribe to Firestore when signed in
  useEffect(() => {
    if (!authReady || !firebaseUser) {
      setCloudStore(null);
      setCloudStaff([]);
      setCloudCatalog([]);
      setCloudShifts([]);
      setCloudOrders([]);
      return;
    }

    let cancelled = false;
    const uid = firebaseUser.uid;
    setCloudBooting(true);
    setAuthError(null);

    let unsubs: (() => void)[] = [];
    const onSnapshotError = (err: Error) => {
      if (cancelled) return;
      setAuthError(formatCloudError(err));
      setCloudBooting(false);
    };

    void ensureStoreInitialized(uid, pendingStoreNameRef.current || firebaseUser.displayName || undefined)
      .then(() => {
        pendingStoreNameRef.current = '';
        if (cancelled) return;
        unsubs = [
          subscribeStoreProfile(
            uid,
            (profile) => {
              setCloudStore(profile);
              setCloudBooting(false);
            },
            onSnapshotError,
          ),
          subscribeStaff(uid, setCloudStaff, onSnapshotError),
          subscribeCatalog(uid, setCloudCatalog, onSnapshotError),
          subscribeShifts(uid, setCloudShifts, onSnapshotError),
          subscribeOrders(uid, setCloudOrders, onSnapshotError),
        ];
      })
      .catch((err) => {
        if (cancelled) return;
        setAuthError(formatCloudError(err));
        setCloudBooting(false);
      });

    return () => {
      cancelled = true;
      for (const u of unsubs) u();
    };
  }, [authReady, firebaseUser, cloudRetryNonce]);

  // Unified workspace data
  const store = isDemoMode ? demoState.store : cloudStore;
  const staff = isDemoMode ? demoState.staff : cloudStaff;
  const catalog = isDemoMode ? demoState.catalog : cloudCatalog;
  const shifts = isDemoMode ? demoState.shifts : cloudShifts;
  const orders = isDemoMode ? demoState.orders : cloudOrders;

  const storeCategoryKey = `vendly_categories_${store?.ownerId || 'demo_store'}`;
  const removedCategoryKey = `vendly_removed_categories_${store?.ownerId || 'demo_store'}`;
  const LEGACY_TEMPLATE_CATEGORIES = ['pizza', 'fast food', 'noodle', 'salad', 'soup', 'bowls'];

  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [removedCategories, setRemovedCategories] = useState<string[]>(LEGACY_TEMPLATE_CATEGORIES);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storeCategoryKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setCustomCategories(parsed.filter((c): c is string => typeof c === 'string' && c.trim().length > 0));
        } else {
          setCustomCategories([]);
        }
      } else {
        setCustomCategories([]);
      }
    } catch {
      setCustomCategories([]);
    }

    try {
      const rawRemoved = localStorage.getItem(removedCategoryKey);
      if (rawRemoved) {
        const parsedRemoved = JSON.parse(rawRemoved);
        if (Array.isArray(parsedRemoved)) {
          setRemovedCategories(
            parsedRemoved
              .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
              .map((c) => c.trim().toLowerCase()),
          );
          return;
        }
      }
    } catch {
      // fall back to removing legacy template categories
    }
    setRemovedCategories(LEGACY_TEMPLATE_CATEGORIES);
  }, [storeCategoryKey, removedCategoryKey]);

  const persistCustomCategories = (next: string[]) => {
    setCustomCategories(next);
    try {
      localStorage.setItem(storeCategoryKey, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const persistRemovedCategories = (next: string[]) => {
    setRemovedCategories(next);
    try {
      localStorage.setItem(removedCategoryKey, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const availableCategories = useMemo(() => {
    const result: string[] = [];
    const seen = new Set<string>();
    const removedSet = new Set(removedCategories);
    const addUnique = (raw: string, allowRemoved: boolean) => {
      const clean = raw.trim().slice(0, 40);
      const lower = clean.toLowerCase();
      if (
        !clean ||
        lower === 'all' ||
        lower === 'favorites' ||
        lower === 'uncategorized' ||
        seen.has(lower)
      ) {
        return;
      }
      if (!allowRemoved && removedSet.has(lower)) return;
      seen.add(lower);
      result.push(clean);
    };
    for (const c of customCategories) addUnique(c, true);
    for (const item of catalog) addUnique(item.category, false);
    return result;
  }, [customCategories, removedCategories, catalog]);

  const handleAddCategory = (rawName: string): string => {
    const clean = rawName.trim().slice(0, 40);
    if (!clean) return '';
    const lower = clean.toLowerCase();
    if (lower === 'all' || lower === 'favorites' || lower === 'uncategorized') return '';
    if (removedCategories.includes(lower)) {
      persistRemovedCategories(removedCategories.filter((c) => c !== lower));
    }
    const existing = availableCategories.find((c) => c.toLowerCase() === lower);
    if (existing) return existing;
    persistCustomCategories([...customCategories, clean]);
    return clean;
  };

  const handleRemoveCategory = (name: string) => {
    const lower = name.trim().toLowerCase();
    if (!lower) return;
    persistCustomCategories(customCategories.filter((c) => c.trim().toLowerCase() !== lower));
    if (!removedCategories.includes(lower)) {
      persistRemovedCategories([...removedCategories, lower]);
    }
  };

  const activeShift = useMemo(
    () => shifts.find((s) => s.status === 'open') || null,
    [shifts],
  );

  // Active cashier & lock state
  const [activeStaffId, setActiveStaffId] = useState<string>(autostart ? 'staff_maya' : '');
  const [terminalLocked, setTerminalLocked] = useState<boolean>(!autostart);
  const [managerUnlocked, setManagerUnlocked] = useState<boolean>(false);
  const [activeView, setActiveView] = useState<ActiveNavView>('register');

  // Auto-resolve activeStaff from shift or staff list
  const activeStaff = useMemo(() => {
    if (activeStaffId) {
      const found = staff.find((s) => s.id === activeStaffId && s.active);
      if (found) return found;
    }
    if (activeShift) {
      const shiftOwner = staff.find((s) => s.id === activeShift.cashierId && s.active);
      if (shiftOwner) return shiftOwner;
    }
    return staff.find((s) => s.active) || null;
  }, [activeStaffId, activeShift, staff]);

  // Live Order Ticket State
  const [ticketItems, setTicketItems] = useState<TicketLineItem[]>([]);
  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>('dine_in');
  const [discountType, setDiscountType] = useState<DiscountType>('amount');
  const [discountValue, setDiscountValue] = useState<number>(0);
  const [orderNote, setOrderNote] = useState<string>('');
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<PaymentMethod>('cash');
  const [isSplitMode, setIsSplitMode] = useState<boolean>(false);

  // Payment & Receipt Modal
  const [checkoutOpen, setCheckoutOpen] = useState<boolean>(false);
  const [completedOrder, setCompletedOrder] = useState<OrderRecord | null>(null);

  const ticketTotals = useMemo(() => {
    const rate = store?.taxRate ?? 0.0825;
    return calculateTicketTotals(ticketItems, discountType, discountValue, rate);
  }, [ticketItems, discountType, discountValue, store?.taxRate]);

  // Auth Actions
  const formatAuthError = (err: unknown): string => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    switch (code) {
      case 'auth/email-already-in-use':
        return 'An account with this email already exists. Switch to Sign In instead.';
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Incorrect email or password. Please check your credentials and try again.';
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/weak-password':
        return 'Password is too weak. Use at least 6 characters.';
      case 'auth/too-many-requests':
        return 'Too many failed attempts. Wait a moment and try again.';
      case 'auth/operation-not-allowed':
        return 'Email/Password sign-in is not enabled in the Firebase console for this project.';
      case 'auth/network-request-failed':
        return 'Network error while contacting Firebase Authentication. Check your connection.';
      default:
        return err instanceof Error ? err.message : 'Authentication failed.';
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      setIsDemoMode(false);
      setTerminalLocked(true);
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailSignUp = async (email: string, password: string, storeName: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    pendingStoreNameRef.current = storeName;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (storeName) {
        await updateProfile(cred.user, { displayName: storeName }).catch(() => {});
      }
      setIsDemoMode(false);
      setTerminalLocked(true);
    } catch (err) {
      pendingStoreNameRef.current = '';
      setAuthError(formatAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResetPassword = async (email: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthNotice(`Password reset email sent to ${email}. Check your inbox.`);
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setIsDemoMode(false);
      setTerminalLocked(true);
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendVerificationEmail = async () => {
    if (!firebaseUser) return;
    setAuthNotice(null);
    try {
      await sendEmailVerification(firebaseUser);
      setAuthNotice(`Verification email sent to ${firebaseUser.email}. Open the link, then click Retry Connection.`);
    } catch (err) {
      setAuthNotice(formatAuthError(err));
    }
  };

  const handleRetryCloudConnection = async () => {
    if (firebaseUser) {
      await firebaseUser.reload().catch(() => {});
    }
    setAuthError(null);
    setCloudRetryNonce((n) => n + 1);
  };

  const handleStartDemoMode = () => {
    setAuthError(null);
    setAuthNotice(null);
    setIsDemoMode(true);
    setTerminalLocked(false);
    const openDemoShift = demoState.shifts.find((s) => s.status === 'open');
    if (openDemoShift) {
      setActiveStaffId(openDemoShift.cashierId);
    } else {
      setTerminalLocked(true);
    }
  };

  const handleSignOut = async () => {
    setTicketItems([]);
    setCompletedOrder(null);
    setCheckoutOpen(false);
    setManagerUnlocked(false);
    if (firebaseUser) {
      await signOut(auth);
    }
    setAccountEmail(null);
    setIsDemoMode(false);
    setActiveStaffId('');
    setTerminalLocked(true);
  };

  const reauthenticateCurrentUser = async (currentPassword?: string) => {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Sign in with a store account to update email or password.');
    }
    const usesPassword = user.providerData.some((p) => p.providerId === 'password');
    if (usesPassword) {
      if (!currentPassword) {
        throw new Error('Enter your current password to continue.');
      }
      if (!user.email) {
        throw new Error('Current account does not have an email address on file.');
      }
      const cred = EmailAuthProvider.credential(user.email, currentPassword);
      await reauthenticateWithCredential(user, cred);
    } else if (user.providerData.some((p) => p.providerId === 'google.com')) {
      await reauthenticateWithPopup(user, googleProvider);
    }
    return user;
  };

  const handleChangeAccountEmail = async (
    newEmail: string,
    currentPassword: string,
  ): Promise<{ message: string; pendingVerification: boolean }> => {
    const cleanEmail = newEmail.trim();
    if (!cleanEmail) {
      throw new Error('Please enter a valid new email address.');
    }
    try {
      const user = await reauthenticateCurrentUser(currentPassword);
      if (user.email && user.email.toLowerCase() === cleanEmail.toLowerCase()) {
        throw new Error('New email address must be different from your current email.');
      }
      try {
        await updateEmail(user, cleanEmail);
        await user.reload().catch(() => {});
        setAccountEmail(auth.currentUser?.email ?? cleanEmail);
        return {
          message: `Account email updated to ${cleanEmail}.`,
          pendingVerification: false,
        };
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        if (code === 'auth/operation-not-allowed') {
          await verifyBeforeUpdateEmail(user, cleanEmail);
          return {
            message: `Verification link sent to ${cleanEmail}. Open the link in your inbox to complete the email change.`,
            pendingVerification: true,
          };
        }
        throw err;
      }
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        throw new Error('Current password is incorrect.');
      }
      if (code === 'auth/invalid-email' || code === 'auth/invalid-new-email') {
        throw new Error('Please enter a valid email address.');
      }
      if (code === 'auth/email-already-in-use') {
        throw new Error('That email address is already registered to another account.');
      }
      if (code === 'auth/requires-recent-login') {
        throw new Error('Please re-enter your current password or sign in again to change email.');
      }
      throw new Error(formatAuthError(err));
    }
  };

  const handleChangeAccountPassword = async (
    currentPassword: string,
    newPassword: string,
  ): Promise<string> => {
    if (newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters.');
    }
    try {
      const user = await reauthenticateCurrentUser(currentPassword);
      await updatePassword(user, newPassword);
      return 'Account password updated successfully.';
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        throw new Error('Current password is incorrect.');
      }
      if (code === 'auth/weak-password') {
        throw new Error('New password must be at least 6 characters.');
      }
      if (code === 'auth/requires-recent-login') {
        throw new Error('Please re-enter your current password or sign in again to change password.');
      }
      throw new Error(formatAuthError(err));
    }
  };

  const handleSendAccountPasswordReset = async (): Promise<string> => {
    const email = auth.currentUser?.email;
    if (!email) {
      throw new Error('No signed-in email address found.');
    }
    try {
      await sendPasswordResetEmail(auth, email);
      return `Password reset email sent to ${email}.`;
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  };

  // Shift & Cashier PIN Actions
  const handleUnlockAndOpenShift = async (
    staffMember: StaffMember,
    openingCash: number,
    registerId: string,
  ) => {
    setActiveStaffId(staffMember.id);
    setManagerUnlocked(staffMember.role === 'manager');

    if (activeShift) {
      if (activeShift.cashierId !== staffMember.id) {
        if (isDemoMode) {
          setDemoState((prev) => ({
            ...prev,
            shifts: prev.shifts.map((s) =>
              s.id === activeShift.id
                ? {
                    ...s,
                    cashierId: staffMember.id,
                    cashierName: staffMember.name,
                    updatedAt: new Date().toISOString(),
                  }
                : s,
            ),
          }));
        } else if (firebaseUser) {
          await switchShiftCashierInFirestore(firebaseUser.uid, activeShift.id, staffMember);
        }
      }
      setTerminalLocked(false);
      return;
    }

    const now = new Date().toISOString();
    const shiftId = `shift_${Date.now()}`;
    const cleanOpening = roundCents(Math.max(0, openingCash));
    const newShift: RegisterShift = {
      id: shiftId,
      ownerId: store?.ownerId || 'demo_store',
      registerId: registerId.trim() || 'Register 01',
      cashierId: staffMember.id,
      cashierName: staffMember.name,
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
      openedAt: now,
      updatedAt: now,
    };

    if (isDemoMode) {
      setDemoState((prev) => ({ ...prev, shifts: [newShift, ...prev.shifts] }));
    } else if (firebaseUser) {
      await openRegisterShiftInFirestore(
        firebaseUser.uid,
        shiftId,
        newShift.registerId,
        staffMember,
        cleanOpening,
      );
    }
    setTerminalLocked(false);
    setActiveView('register');
  };

  // Ticket Actions
  const handleAddItem = (item: CatalogItem) => {
    setTicketItems((prev) => {
      const existing = prev.find((l) => l.itemId === item.id);
      if (existing) {
        return prev.map((l) => (l.itemId === item.id ? { ...l, qty: l.qty + 1 } : l));
      }
      return [
        ...prev,
        {
          itemId: item.id,
          sku: item.sku,
          name: item.name,
          category: item.category,
          imageKey: item.imageKey,
          unitPrice: item.price,
          qty: 1,
          variantLabel: item.category,
          note: '',
        },
      ];
    });
  };

  const handleAddCustomItem = (name: string, price: number) => {
    const cleanName = name.trim().slice(0, 80);
    const cleanPrice = roundCents(Math.max(0, price));
    if (!cleanName) return;
    setTicketItems((prev) => {
      const existing = prev.find(
        (l) =>
          l.sku === 'CUSTOM' &&
          l.category === 'Others' &&
          l.name.toLowerCase() === cleanName.toLowerCase() &&
          l.unitPrice === cleanPrice,
      );
      if (existing) {
        return prev.map((l) =>
          l.itemId === existing.itemId ? { ...l, qty: l.qty + 1 } : l,
        );
      }
      return [
        ...prev,
        {
          itemId: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          sku: 'CUSTOM',
          name: cleanName,
          category: 'Others',
          imageKey: '',
          unitPrice: cleanPrice,
          qty: 1,
          variantLabel: 'Others',
          note: '',
        },
      ];
    });
  };

  const handleUpdateQty = (itemId: string, delta: number) => {
    setTicketItems((prev) =>
      prev
        .map((line) => {
          if (line.itemId !== itemId) return line;
          const nextQty = line.qty + delta;
          return { ...line, qty: nextQty };
        })
        .filter((line) => line.qty > 0),
    );
  };

  const handleRemoveLine = (itemId: string) => {
    setTicketItems((prev) => prev.filter((l) => l.itemId !== itemId));
  };

  const handleClearTicket = () => {
    setTicketItems([]);
    setDiscountValue(0);
    setOrderNote('');
  };

  // Checkout Completion
  const handleConfirmPayment = async (
    payments: PaymentAllocation[],
    customerEmail: string,
  ) => {
    if (!store || !activeShift || !activeStaff) return;
    const now = new Date().toISOString();
    const orderNum = `ORD-${1001 + orders.length}`;
    const orderId = `ord_${Date.now()}`;

    const newOrder: OrderRecord = {
      id: orderId,
      ownerId: store.ownerId,
      shiftId: activeShift.id,
      orderNumber: orderNum,
      cashierId: activeStaff.id,
      cashierName: activeStaff.name,
      fulfillmentType,
      status: 'completed',
      items: ticketItems,
      subtotal: ticketTotals.subtotal,
      discountType,
      discountValue,
      discountAmount: ticketTotals.discountAmount,
      taxRate: store.taxRate,
      taxAmount: ticketTotals.taxAmount,
      total: ticketTotals.total,
      refundedAmount: 0,
      payments,
      orderNote,
      customerEmail,
      refundReason: '',
      approvedBy: '',
      createdAt: now,
      updatedAt: now,
    };

    if (isDemoMode) {
      let cashDelta = 0;
      let cardDelta = 0;
      let ewalletDelta = 0;
      for (const p of payments) {
        if (p.method === 'cash') cashDelta = roundCents(cashDelta + p.amount);
        if (p.method === 'card') cardDelta = roundCents(cardDelta + p.amount);
        if (p.method === 'ewallet') ewalletDelta = roundCents(ewalletDelta + p.amount);
      }

      setDemoState((prev) => ({
        ...prev,
        orders: [newOrder, ...prev.orders],
        shifts: prev.shifts.map((s) =>
          s.id === activeShift.id
            ? {
                ...s,
                cashSalesTotal: roundCents(s.cashSalesTotal + cashDelta),
                cardSalesTotal: roundCents(s.cardSalesTotal + cardDelta),
                ewalletSalesTotal: roundCents(s.ewalletSalesTotal + ewalletDelta),
                expectedCash: roundCents(s.expectedCash + cashDelta),
                orderCount: s.orderCount + 1,
                updatedAt: now,
              }
            : s,
        ),
      }));
    } else if (firebaseUser) {
      await completeOrderInFirestore(firebaseUser.uid, newOrder, activeShift, catalog);
    }

    setCompletedOrder(newOrder);
    if (store.autoPrintReceipt) {
      setTimeout(() => window.print(), 250);
    }
  };

  const handleSendReceiptEmail = async (orderId: string, email: string) => {
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId ? { ...o, customerEmail: email, updatedAt: new Date().toISOString() } : o,
        ),
      }));
    } else if (firebaseUser) {
      await updateOrderReceiptEmailInFirestore(firebaseUser.uid, orderId, email);
    }
    setCompletedOrder((prev) => (prev && prev.id === orderId ? { ...prev, customerEmail: email } : prev));
  };

  const handleStartNewOrder = () => {
    setCompletedOrder(null);
    setCheckoutOpen(false);
    handleClearTicket();
  };

  // Refund / Void
  const handleProcessRefundOrVoid = async (
    order: OrderRecord,
    refundAmount: number,
    isVoid: boolean,
    reason: string,
    approvedBy: string,
  ) => {
    const outcome = calculateRefundOutcome(order, refundAmount, isVoid);
    if (!outcome.valid) {
      throw new Error(outcome.error || 'Refund rejected.');
    }

    const refundDelta = roundCents(outcome.newRefundedAmount - order.refundedAmount);
    const now = new Date().toISOString();

    if (isDemoMode) {
      const hadCashPayment = order.payments.some((p) => p.method === 'cash');
      const cashDrawerDelta = hadCashPayment ? refundDelta : 0;

      setDemoState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === order.id
            ? {
                ...o,
                status: outcome.nextStatus,
                refundedAmount: outcome.newRefundedAmount,
                refundReason: reason,
                approvedBy,
                updatedAt: now,
              }
            : o,
        ),
        shifts: prev.shifts.map((s) =>
          s.status === 'open' && s.id === activeShift?.id
            ? {
                ...s,
                refundsTotal: roundCents(s.refundsTotal + refundDelta),
                expectedCash: roundCents(Math.max(0, s.expectedCash - cashDrawerDelta)),
                refundCount: isVoid ? s.refundCount : s.refundCount + 1,
                voidCount: isVoid ? s.voidCount + 1 : s.voidCount,
                updatedAt: now,
              }
            : s,
        ),
      }));
    } else if (firebaseUser) {
      await processRefundOrVoidInFirestore(
        firebaseUser.uid,
        order,
        outcome.newRefundedAmount,
        outcome.nextStatus,
        reason,
        approvedBy,
        refundDelta,
        isVoid,
        activeShift || undefined,
      );
    }
  };

  // Shift Close
  const handleCloseShift = async (shiftId: string, countedCash: number, closeNotes: string) => {
    const now = new Date().toISOString();
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        shifts: prev.shifts.map((s) =>
          s.id === shiftId
            ? {
                ...s,
                status: 'closed',
                countedCash: roundCents(countedCash),
                closeNotes,
                closedAt: now,
                updatedAt: now,
              }
            : s,
        ),
      }));
    } else if (firebaseUser) {
      await closeRegisterShiftInFirestore(firebaseUser.uid, shiftId, countedCash, closeNotes);
    }
    handleClearTicket();
  };

  // Catalog & Settings
  const handleUnlockWithPin = (pin: string) => {
    const match = staff.find((s) => s.active && s.role === 'manager' && s.pin === pin);
    if (match) {
      setManagerUnlocked(true);
      return true;
    }
    return false;
  };

  const handleToggleFavorite = async (item: CatalogItem) => {
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        catalog: prev.catalog.map((c) => (c.id === item.id ? { ...c, favorite: !c.favorite } : c)),
      }));
    } else if (firebaseUser) {
      await toggleFavoriteItemInFirestore(firebaseUser.uid, item.id, !item.favorite);
    }
  };

  const handleSaveCatalogItem = async (item: CatalogItem, isNew: boolean) => {
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        catalog: isNew
          ? [...prev.catalog, item]
          : prev.catalog.map((c) => (c.id === item.id ? item : c)),
      }));
    } else if (firebaseUser) {
      await saveCatalogItemInFirestore(firebaseUser.uid, item, isNew);
    }
  };

  const handleDeleteCatalogItem = async (itemId: string) => {
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        catalog: prev.catalog.filter((c) => c.id !== itemId),
      }));
    } else if (firebaseUser) {
      await deleteCatalogItemInFirestore(firebaseUser.uid, itemId);
    }
  };

  const handleSaveStoreSettings = async (updates: Partial<StoreProfile>) => {
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        store: { ...prev.store, ...updates, updatedAt: new Date().toISOString() },
      }));
    } else if (firebaseUser) {
      await saveStoreSettingsInFirestore(firebaseUser.uid, updates);
    }
  };

  const handleSaveStaffMember = async (member: StaffMember, isNew: boolean) => {
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        staff: isNew
          ? [...prev.staff, member]
          : prev.staff.map((m) => (m.id === member.id ? member : m)),
      }));
    } else if (firebaseUser) {
      await saveStaffMemberInFirestore(firebaseUser.uid, member, isNew);
    }
  };

  // Loading Screen
  if (!authReady || (firebaseUser && cloudBooting)) {
    return (
      <div className="min-h-screen bg-[#DDE9E5] flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-[#E5EAE8] px-8 py-6 text-center shadow-sm">
          <div className="w-10 h-10 rounded-xl bg-[#138B67] text-white font-display font-bold flex items-center justify-center mx-auto mb-3">
            V
          </div>
          <p className="text-sm font-semibold text-[#111827]">Loading VENDLY Terminal...</p>
          <p className="text-xs text-[#6B7280] mt-1">Preparing store catalog and active shift</p>
        </div>
      </div>
    );
  }

  // Step 1: Account Sign-In Screen
  if (!firebaseUser && !isDemoMode) {
    return (
      <StoreSignInScreen
        onEmailSignIn={handleEmailSignIn}
        onEmailSignUp={handleEmailSignUp}
        onResetPassword={handleResetPassword}
        onGoogleSignIn={handleGoogleSignIn}
        onStartDemoMode={handleStartDemoMode}
        authLoading={authLoading}
        authError={authError}
        authNotice={authNotice}
      />
    );
  }

  if (!store) {
    if (authError) {
      return (
        <div className="min-h-screen bg-[#DDE9E5] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-2xl border border-[#E5EAE8] p-6 shadow-sm">
            <h2 className="font-display text-lg font-bold text-[#111827] mb-1">
              Firestore Connection Error
            </h2>
            <p className="text-xs text-[#6B7280] mb-4">
              Signed in as {firebaseUser?.email || 'your account'}, but Firestore could not initialize
              the store profile. Check that Firestore Database and security rules are published in
              your project.
            </p>
            <div
              role="alert"
              className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 break-words"
            >
              {authError}
            </div>
            {authNotice && (
              <div
                role="status"
                className="mb-4 p-3 rounded-xl bg-[#E8F5F0] border border-[#138B67]/30 text-xs text-[#0F7355]"
              >
                {authNotice}
              </div>
            )}
            <div className="flex flex-col gap-2">
              {firebaseUser && !firebaseUser.emailVerified && (
                <button
                  type="button"
                  onClick={() => void handleSendVerificationEmail()}
                  className="w-full py-2.5 px-4 rounded-xl border border-[#138B67] text-[#138B67] hover:bg-[#E8F5F0] text-sm font-semibold transition-colors cursor-pointer"
                >
                  Send Email Verification Link
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleRetryCloudConnection()}
                className="w-full py-2.5 px-4 rounded-xl bg-[#138B67] hover:bg-[#0F7355] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Retry Connection
              </button>
              <button
                type="button"
                onClick={handleStartDemoMode}
                className="w-full py-2.5 px-4 rounded-xl border border-[#DDE5E2] bg-[#F8FAF9] hover:bg-[#EFF4F2] text-[#111827] text-sm font-semibold transition-colors cursor-pointer"
              >
                Launch Local Demo Terminal
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full py-2 px-4 rounded-xl text-xs font-medium text-[#6B7280] hover:bg-[#F3F6F5] transition-colors cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-[#DDE9E5] flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-[#E5EAE8] p-6 text-sm text-[#374151]">
          Initializing store profile...
        </div>
      </div>
    );
  }

  // Step 2: Cashier PIN & Shift Open Screen (required when terminal is locked or no open shift and viewing register)
  if (terminalLocked || (!activeShift && activeView === 'register')) {
    return (
      <CashierShiftGate
        store={store}
        staff={staff}
        activeShift={activeShift}
        isDemoMode={isDemoMode}
        onUnlockAndOpenShift={handleUnlockAndOpenShift}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  const resolvedStaff: StaffMember = activeStaff || {
    id: 'staff_default',
    ownerId: store.ownerId,
    name: 'Cashier',
    badgeCode: 'VND-100',
    pin: '1234',
    role: 'cashier',
    active: true,
  };

  return (
    <div className="min-h-screen bg-[#DDE9E5] md:p-4 lg:p-6 flex items-center justify-center">
      <div className="w-full max-w-[1440px] h-screen md:h-[calc(100vh-3rem)] bg-white md:rounded-[26px] border border-[#D9E5E0] shadow-sm overflow-hidden flex">
        <SidebarNav
          activeView={activeView}
          onSelectView={(v) => {
            setActiveView(v);
            if (v === 'register' && !activeShift) {
              setTerminalLocked(true);
            }
          }}
          activeStaff={resolvedStaff}
          hasOpenShift={Boolean(activeShift)}
          onLockTerminal={() => setTerminalLocked(true)}
          onSignOut={() => void handleSignOut()}
        />

        <main className="flex-1 flex min-w-0 h-full overflow-hidden">
          {activeView === 'register' && activeShift && (
            <RegisterWorkspace
              store={store}
              activeShift={activeShift}
              activeStaff={resolvedStaff}
              catalog={catalog}
              categories={availableCategories}
              ticketItems={ticketItems}
              fulfillmentType={fulfillmentType}
              discountType={discountType}
              discountValue={discountValue}
              orderNote={orderNote}
              selectedPaymentMethod={selectedPaymentMethod}
              isSplitMode={isSplitMode}
              onAddItem={handleAddItem}
              onAddCustomItem={handleAddCustomItem}
              onUpdateQty={handleUpdateQty}
              onRemoveLine={handleRemoveLine}
              onClearTicket={handleClearTicket}
              onChangeFulfillment={setFulfillmentType}
              onChangeDiscount={(t, v) => {
                setDiscountType(t);
                setDiscountValue(v);
              }}
              onChangeOrderNote={setOrderNote}
              onSelectPaymentMethod={setSelectedPaymentMethod}
              onToggleSplitMode={setIsSplitMode}
              onToggleFavorite={(item) => void handleToggleFavorite(item)}
              onOpenCheckout={() => {
                setCompletedOrder(null);
                setCheckoutOpen(true);
              }}
            />
          )}

          {activeView === 'shift' && (
            <ShiftSummaryView
              store={store}
              activeShift={activeShift}
              shifts={shifts}
              onCloseShift={handleCloseShift}
              onRequestOpenNewShift={() => setTerminalLocked(true)}
            />
          )}

          {activeView === 'orders' && (
            <OrdersRefundsView
              store={store}
              orders={orders}
              staff={staff}
              activeStaff={resolvedStaff}
              onProcessRefundOrVoid={handleProcessRefundOrVoid}
            />
          )}

          {activeView === 'catalog' && (
            <CatalogView
              store={store}
              catalog={catalog}
              categories={availableCategories}
              staff={staff}
              activeStaff={resolvedStaff}
              managerUnlocked={managerUnlocked}
              onUnlockWithPin={handleUnlockWithPin}
              onAddCategory={handleAddCategory}
              onRemoveCategory={handleRemoveCategory}
              onSaveItem={handleSaveCatalogItem}
              onDeleteItem={handleDeleteCatalogItem}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              store={store}
              staff={staff}
              activeStaff={resolvedStaff}
              managerUnlocked={managerUnlocked}
              isDemoMode={isDemoMode}
              userEmail={accountEmail}
              hasPasswordProvider={
                firebaseUser?.providerData.some((p) => p.providerId === 'password') ?? false
              }
              onUnlockWithPin={handleUnlockWithPin}
              onSaveStoreSettings={handleSaveStoreSettings}
              onSaveStaffMember={handleSaveStaffMember}
              onChangeAccountEmail={handleChangeAccountEmail}
              onChangeAccountPassword={handleChangeAccountPassword}
              onSendAccountPasswordReset={handleSendAccountPasswordReset}
              onGoogleSignIn={handleGoogleSignIn}
              onSignOut={() => void handleSignOut()}
            />
          )}
        </main>

        {checkoutOpen && (
          <PaymentReceiptModal
            store={store}
            totalDue={ticketTotals.total}
            initialMethod={selectedPaymentMethod}
            initialSplitMode={isSplitMode}
            completedOrder={completedOrder}
            onClose={() => setCheckoutOpen(false)}
            onConfirmPayment={handleConfirmPayment}
            onSendReceiptEmail={handleSendReceiptEmail}
            onStartNewOrder={handleStartNewOrder}
          />
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <VendlyTerminal />
    </ErrorBoundary>
  );
}
