import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Delete,
  DollarSign,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Mail,
  ShieldCheck,
  Store,
} from 'lucide-react';
import type { RegisterShift, StaffMember, StoreProfile } from '../types/pos';
import { formatCurrency } from '../utils/posMath';

interface StoreSignInScreenProps {
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (email: string, password: string, storeName: string) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onStartDemoMode: () => void;
  authLoading: boolean;
  authError: string | null;
  authNotice: string | null;
}

export function StoreSignInScreen({
  onEmailSignIn,
  onEmailSignUp,
  onResetPassword,
  onGoogleSignIn,
  onStartDemoMode,
  authLoading,
  authError,
  authNotice,
}: StoreSignInScreenProps) {
  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [storeName, setStoreName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const displayedError = localError || authError;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setLocalError('Please enter your email address.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }

    if (authTab === 'signup') {
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }
      await onEmailSignUp(cleanEmail, password, storeName.trim());
    } else {
      await onEmailSignIn(cleanEmail, password);
    }
  };

  const handleForgotPassword = async () => {
    setLocalError(null);
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setLocalError('Enter your email address first to receive a password reset link.');
      return;
    }
    await onResetPassword(cleanEmail);
  };

  return (
    <div className="min-h-screen bg-[#DDE9E5] flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-4xl bg-white rounded-3xl border border-[#E5EAE8] shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-2 items-stretch">
        {/* Left Brand Panel */}
        <div className="bg-[#138B67] text-white p-8 md:p-10 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-8">
              <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center">
                <Store className="w-6 h-6 text-white" />
              </div>
              <span className="font-display text-2xl font-bold tracking-tight">VENDLY</span>
            </div>
            <h1 className="font-display text-3xl font-bold leading-tight mb-4">
              Point of Sale &amp; Register Terminal
            </h1>
            <p className="text-white/85 text-sm leading-relaxed mb-8">
              Ring up items with instant barcode lookup, accept split cash, card, and e-wallet
              payments, process manager-approved refunds, and reconcile end-of-day cash drawers.
            </p>
          </div>

          <div className="space-y-3 border-t border-white/15 pt-6 text-xs text-white/85">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Account-isolated cloud storage in Firestore</span>
            </div>
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-4 h-4 shrink-0" />
              <span>Quick cashier PIN sign-in &amp; manager refund overrides</span>
            </div>
            <div className="flex items-center gap-2.5">
              <BadgeCheck className="w-4 h-4 shrink-0" />
              <span>Thermal receipt printing, download &amp; shift closeout</span>
            </div>
          </div>
        </div>

        {/* Right Sign-In / Sign-Up Panel */}
        <div className="p-8 md:p-10 flex flex-col justify-center bg-white">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <p className="text-xs font-medium text-[#138B67] mb-0.5">Terminal Access</p>
              <h2 className="font-display text-2xl font-bold text-[#111827]">
                {authTab === 'signin' ? 'Sign in to your store' : 'Create a store account'}
              </h2>
            </div>
          </div>

          {/* Mode Tabs */}
          <div
            role="tablist"
            aria-label="Account authentication mode"
            className="grid grid-cols-2 p-1 rounded-xl bg-[#F3F6F5] border border-[#E5EAE8] mb-5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'signin'}
              onClick={() => {
                setAuthTab('signin');
                setLocalError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                authTab === 'signin'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'signup'}
              onClick={() => {
                setAuthTab('signup');
                setLocalError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                authTab === 'signup'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              Create Account
            </button>
          </div>

          {displayedError && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700"
            >
              {displayedError}
            </div>
          )}

          {authNotice && (
            <div
              role="status"
              className="mb-4 p-3 rounded-xl bg-[#E8F5F0] border border-[#138B67]/30 text-xs text-[#0F7355]"
            >
              {authNotice}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5" noValidate>
            {authTab === 'signup' && (
              <div>
                <label htmlFor="auth-store-name" className="block text-xs font-medium text-[#374151] mb-1">
                  Store Name
                </label>
                <input
                  id="auth-store-name"
                  type="text"
                  maxLength={80}
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="Grill & Market Bistro"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDE5E2] text-sm focus:outline-none focus:border-[#138B67]"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-[#374151] mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setLocalError(null);
                  }}
                  placeholder="owner@yourstore.com"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#DDE5E2] text-sm focus:outline-none focus:border-[#138B67]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="auth-password" className="block text-xs font-medium text-[#374151]">
                  Password
                </label>
                {authTab === 'signin' && (
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={() => void handleForgotPassword()}
                    className="text-[11px] font-medium text-[#138B67] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={authTab === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setLocalError(null);
                  }}
                  placeholder={authTab === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-[#DDE5E2] text-sm focus:outline-none focus:border-[#138B67]"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {authTab === 'signup' && (
              <div>
                <label htmlFor="auth-confirm-password" className="block text-xs font-medium text-[#374151] mb-1">
                  Confirm Password
                </label>
                <input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setLocalError(null);
                  }}
                  placeholder="Re-enter your password"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDE5E2] text-sm focus:outline-none focus:border-[#138B67]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3 px-4 rounded-xl bg-[#138B67] hover:bg-[#0F7355] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#138B67]"
            >
              {authLoading
                ? authTab === 'signup'
                  ? 'Creating Account...'
                  : 'Signing In...'
                : authTab === 'signup'
                  ? 'Create Store Account'
                  : 'Sign In to Store'}
            </button>
          </form>

          <div className="relative py-3.5 flex items-center">
            <div className="flex-grow border-t border-[#E5EAE8]" />
            <span className="px-3 text-xs text-[#6B7280]">or</span>
            <div className="flex-grow border-t border-[#E5EAE8]" />
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => void onGoogleSignIn()}
              disabled={authLoading}
              className="w-full py-2.5 px-4 rounded-xl border border-[#DDE5E2] bg-white hover:bg-[#F8FAF9] disabled:opacity-60 text-[#111827] font-semibold text-xs flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>

            <button
              type="button"
              onClick={onStartDemoMode}
              className="w-full py-2.5 px-4 rounded-xl bg-[#F8FAF9] hover:bg-[#EFF4F2] border border-[#DDE5E2] text-[#374151] font-semibold text-xs transition-colors cursor-pointer"
            >
              Launch Local Demo Terminal
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface CashierShiftGateProps {
  store: StoreProfile;
  staff: StaffMember[];
  activeShift: RegisterShift | null;
  isDemoMode: boolean;
  onUnlockAndOpenShift: (
    staffMember: StaffMember,
    openingCash: number,
    registerId: string,
  ) => Promise<void>;
  onSignOut: () => void;
}

const QUICK_FLOATS = [100, 150, 200, 300, 500];

export function CashierShiftGate({
  store,
  staff,
  activeShift,
  isDemoMode,
  onUnlockAndOpenShift,
  onSignOut,
}: CashierShiftGateProps) {
  const activeStaffList = staff.filter((s) => s.active);
  const [pinInput, setPinInput] = useState('');
  const [badgeInput, setBadgeInput] = useState('');
  const [selectedStaffId, setSelectedStaffId] = useState<string>(activeStaffList[0]?.id || '');
  const [openingCashInput, setOpeningCashInput] = useState('200.00');
  const [registerId, setRegisterId] = useState(store.registerName || 'Register 01');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedStaff =
    activeStaffList.find((s) => s.id === selectedStaffId) || activeStaffList[0] || null;

  useEffect(() => {
    if (!selectedStaff && activeStaffList[0]) {
      setSelectedStaffId(activeStaffList[0].id);
    }
  }, [activeStaffList, selectedStaff]);

  const handleDigit = (digit: string) => {
    setError(null);
    setPinInput((prev) => (prev.length < 6 ? prev + digit : prev));
  };

  const handleBackspace = () => {
    setError(null);
    setPinInput((prev) => prev.slice(0, -1));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);

    let matched: StaffMember | undefined;
    if (badgeInput.trim()) {
      const code = badgeInput.trim().toLowerCase();
      matched = activeStaffList.find(
        (s) => s.badgeCode.toLowerCase() === code && (!pinInput || s.pin === pinInput),
      );
      if (!matched) {
        setError('Badge code or PIN did not match an active staff member.');
        return;
      }
    } else {
      if (!pinInput) {
        setError('Enter your 4-digit cashier PIN to continue.');
        return;
      }
      if (selectedStaff && selectedStaff.pin === pinInput) {
        matched = selectedStaff;
      } else {
        matched = activeStaffList.find((s) => s.pin === pinInput);
      }
      if (!matched) {
        setError('Invalid PIN. Try Cashier PIN 1234 or Manager PIN 9999.');
        return;
      }
    }

    const parsedFloat = Number.parseFloat(openingCashInput);
    if (!activeShift && (!Number.isFinite(parsedFloat) || parsedFloat < 0)) {
      setError('Opening cash drawer count must be $0.00 or greater.');
      return;
    }

    setSubmitting(true);
    try {
      await onUnlockAndOpenShift(matched, Number.isFinite(parsedFloat) ? parsedFloat : 200, registerId);
    } finally {
      setSubmitting(false);
    }
  };

  const sym = store.currencySymbol || '$';

  return (
    <div className="min-h-screen bg-[#DDE9E5] flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-4xl bg-white rounded-3xl border border-[#E5EAE8] shadow-sm overflow-hidden">
        {/* Top Bar */}
        <div className="px-6 py-4 border-b border-[#EEF2F0] flex flex-wrap items-center justify-between gap-4 bg-[#F8FAF9]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#138B67] text-white flex items-center justify-center font-display font-bold">
              V
            </div>
            <div>
              <h1 className="font-display text-base font-bold text-[#111827]">{store.storeName}</h1>
              <p className="text-xs text-[#6B7280]">
                {activeShift
                  ? `Open Shift · ${activeShift.registerId} · Active: ${activeShift.cashierName}`
                  : 'New Register Session · Cashier Sign-In & Drawer Count'}
                {isDemoMode ? ' · Local Demo' : ' · Cloud Synced'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E5EAE8] bg-white text-xs font-medium text-[#374151] hover:bg-[#F3F6F5] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#EEF2F0]">
          {/* Left: Staff Selection & PIN Keypad */}
          <div className="p-6 md:p-8">
            <h2 className="font-display text-lg font-bold text-[#111827] mb-1">
              {activeShift ? 'Switch Cashier / Unlock Register' : 'Cashier PIN or Badge Sign-In'}
            </h2>
            <p className="text-xs text-[#6B7280] mb-4">
              Select your profile or scan a badge, then enter your PIN.
            </p>

            {/* Quick Staff Cards */}
            <div className="grid grid-cols-2 gap-2.5 mb-4">
              {activeStaffList.map((member) => {
                const isSelected = selectedStaff?.id === member.id;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => {
                      setSelectedStaffId(member.id);
                      setBadgeInput('');
                      setError(null);
                    }}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#138B67] bg-[#E8F5F0]/60'
                        : 'border-[#E5EAE8] bg-white hover:bg-[#F8FAF9]'
                    }`}
                  >
                    <p className="text-sm font-semibold text-[#111827] truncate">{member.name}</p>
                    <p className="text-[11px] text-[#6B7280] capitalize">
                      {member.role} · {member.badgeCode}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Badge Scanner Field */}
            <div className="mb-4">
              <label htmlFor="badge-code-input" className="block text-xs font-medium text-[#374151] mb-1">
                Badge ID (optional quick scan)
              </label>
              <input
                id="badge-code-input"
                type="text"
                value={badgeInput}
                onChange={(e) => {
                  setBadgeInput(e.target.value);
                  setError(null);
                }}
                placeholder="Scan badge e.g. VND-101 or MGR-900"
                className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] text-sm font-mono focus:outline-none focus:border-[#138B67]"
              />
            </div>

            {/* PIN Input & Visual Dots */}
            <div className="mb-4">
              <label htmlFor="cashier-pin-input" className="block text-xs font-medium text-[#374151] mb-1">
                Passcode PIN (Demo: 1234 Cashier · 9999 Manager)
              </label>
              <input
                id="cashier-pin-input"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value.replace(/\D/g, ''));
                  setError(null);
                }}
                placeholder="Enter 4-digit PIN"
                className="w-full px-3 py-2.5 rounded-xl border border-[#DDE5E2] text-center tracking-[0.45em] placeholder:tracking-normal placeholder:font-sans placeholder:text-sm font-mono text-base font-semibold focus:outline-none focus:border-[#138B67]"
              />
            </div>

            {/* Numeric Keypad */}
            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleDigit(digit)}
                  className="h-11 rounded-xl border border-[#E5EAE8] bg-[#F8FAF9] hover:bg-[#EFF4F2] text-base font-semibold text-[#111827] tabular-nums transition-colors cursor-pointer"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setPinInput('');
                  setError(null);
                }}
                className="h-11 rounded-xl border border-[#E5EAE8] bg-white hover:bg-[#F3F6F5] text-xs font-semibold text-[#6B7280] transition-colors cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => handleDigit('0')}
                className="h-11 rounded-xl border border-[#E5EAE8] bg-[#F8FAF9] hover:bg-[#EFF4F2] text-base font-semibold text-[#111827] tabular-nums transition-colors cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                aria-label="Backspace PIN"
                className="h-11 rounded-xl border border-[#E5EAE8] bg-white hover:bg-[#F3F6F5] flex items-center justify-center text-[#6B7280] transition-colors cursor-pointer"
              >
                <Delete className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Right: Opening Cash Drawer Count or Active Shift Unlock */}
          <div className="p-6 md:p-8 flex flex-col justify-between bg-[#FBFDFC]">
            <div>
              {activeShift ? (
                <>
                  <h2 className="font-display text-lg font-bold text-[#111827] mb-1">
                    Active Register Session
                  </h2>
                  <p className="text-xs text-[#6B7280] mb-5">
                    A shift is already open on {activeShift.registerId}. Unlock with your PIN to
                    resume ringing orders.
                  </p>
                  <div className="bg-white rounded-2xl border border-[#E5EAE8] p-4 space-y-2.5 text-sm">
                    <div className="flex justify-between">
                      <span className="text-[#6B7280]">Opened</span>
                      <span className="font-medium text-[#111827] tabular-nums">
                        {new Date(activeShift.openedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#6B7280]">Opening Drawer</span>
                      <span className="font-medium text-[#111827] tabular-nums">
                        {formatCurrency(activeShift.openingCash, sym)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#6B7280]">Expected Cash</span>
                      <span className="font-semibold text-[#138B67] tabular-nums">
                        {formatCurrency(activeShift.expectedCash, sym)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#6B7280]">Orders Recorded</span>
                      <span className="font-medium text-[#111827] tabular-nums">
                        {activeShift.orderCount}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="font-display text-lg font-bold text-[#111827] mb-1">
                    Opening Cash Drawer Count
                  </h2>
                  <p className="text-xs text-[#6B7280] mb-5">
                    Verify the starting cash till before opening the register for sales.
                  </p>

                  <div className="mb-4">
                    <label htmlFor="register-id-input" className="block text-xs font-medium text-[#374151] mb-1">
                      Terminal / Register
                    </label>
                    <input
                      id="register-id-input"
                      type="text"
                      value={registerId}
                      onChange={(e) => setRegisterId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-[#DDE5E2] bg-white text-sm font-medium focus:outline-none focus:border-[#138B67]"
                    />
                  </div>

                  <div className="mb-4">
                    <label htmlFor="opening-cash-input" className="block text-xs font-medium text-[#374151] mb-1">
                      Opening Drawer Float ({sym})
                    </label>
                    <div className="relative">
                      <DollarSign className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="opening-cash-input"
                        type="number"
                        step="0.01"
                        min="0"
                        value={openingCashInput}
                        onChange={(e) => setOpeningCashInput(e.target.value)}
                        className="w-full pl-9 pr-4 py-3 rounded-xl border border-[#DDE5E2] bg-white text-lg font-bold font-mono tabular-nums text-[#111827] focus:outline-none focus:border-[#138B67]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 mb-6">
                    {QUICK_FLOATS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setOpeningCashInput(amt.toFixed(2))}
                        className="px-3 py-1.5 rounded-lg border border-[#E5EAE8] bg-white hover:bg-[#E8F5F0] hover:border-[#138B67] text-xs font-semibold text-[#374151] tabular-nums transition-colors cursor-pointer"
                      >
                        {sym}
                        {amt}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {error && (
                <div
                  role="alert"
                  className="mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700"
                >
                  {error}
                </div>
              )}
            </div>

            <div className="pt-6 space-y-2.5">
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 px-4 rounded-xl bg-[#138B67] hover:bg-[#0F7355] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#138B67]"
              >
                {submitting
                  ? 'Starting Session...'
                  : activeShift
                    ? 'Unlock Register'
                    : 'Open Shift & Start Register'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPinInput('1234');
                  setError(null);
                }}
                className="w-full py-2 px-3 rounded-xl text-xs font-medium text-[#138B67] hover:bg-[#E8F5F0] transition-colors cursor-pointer"
              >
                Fill Demo Cashier PIN (1234)
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
