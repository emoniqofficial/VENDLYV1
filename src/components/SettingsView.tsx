import { useState } from 'react';
import { Check, Lock, Plus, UserCheck } from 'lucide-react';
import type { StaffMember, StaffRole, StoreProfile } from '../types/pos';

interface SettingsViewProps {
  store: StoreProfile;
  staff: StaffMember[];
  activeStaff: StaffMember;
  managerUnlocked: boolean;
  isDemoMode: boolean;
  userEmail: string | null;
  onUnlockWithPin: (pin: string) => boolean;
  onSaveStoreSettings: (updates: Partial<StoreProfile>) => Promise<void>;
  onSaveStaffMember: (member: StaffMember, isNew: boolean) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => void;
}

export function SettingsView({
  store,
  staff,
  activeStaff,
  managerUnlocked,
  isDemoMode,
  userEmail,
  onUnlockWithPin,
  onSaveStoreSettings,
  onSaveStaffMember,
  onGoogleSignIn,
  onSignOut,
}: SettingsViewProps) {
  const canEdit = activeStaff.role === 'manager' || managerUnlocked;

  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const [storeName, setStoreName] = useState(store.storeName);
  const [registerName, setRegisterName] = useState(store.registerName);
  const [taxRatePct, setTaxRatePct] = useState((store.taxRate * 100).toFixed(2));
  const [currencySymbol, setCurrencySymbol] = useState(store.currencySymbol);
  const [receiptHeader, setReceiptHeader] = useState(store.receiptHeader);
  const [receiptFooter, setReceiptFooter] = useState(store.receiptFooter);
  const [paperWidth, setPaperWidth] = useState<'80mm' | '58mm'>(store.printerPaperWidth);
  const [autoPrint, setAutoPrint] = useState(store.autoPrintReceipt);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffBadge, setNewStaffBadge] = useState('');
  const [newStaffPin, setNewStaffPin] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<StaffRole>('cashier');

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (onUnlockWithPin(pinInput.trim())) {
      setPinInput('');
      setPinError(null);
    } else {
      setPinError('Invalid Manager PIN. Demo Manager PIN is 9999.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      const parsedTax = Math.max(0, Math.min(50, Number.parseFloat(taxRatePct) || 0)) / 100;
      await onSaveStoreSettings({
        storeName,
        registerName,
        taxRate: parsedTax,
        currencySymbol,
        receiptHeader,
        receiptFooter,
        printerPaperWidth: paperWidth,
        autoPrintReceipt: autoPrint,
      });
      setSavedMsg('Store tax and receipt settings saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !newStaffName.trim() || newStaffPin.length < 4) return;
    const member: StaffMember = {
      id: `staff_${Date.now()}`,
      ownerId: store.ownerId,
      name: newStaffName.trim(),
      badgeCode: newStaffBadge.trim() || `VND-${Math.floor(100 + Math.random() * 899)}`,
      pin: newStaffPin.replace(/\D/g, '').slice(0, 6),
      role: newStaffRole,
      active: true,
    };
    await onSaveStaffMember(member, true);
    setNewStaffName('');
    setNewStaffBadge('');
    setNewStaffPin('');
  };

  return (
    <div className="flex-1 bg-[#F8FAF9] overflow-y-auto p-6 pb-24 md:pb-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-bold text-[#111827]">
              Store, Tax &amp; Printer Settings
            </h1>
            <p className="text-xs text-[#6B7280]">
              Configure tax rates, receipt header/footer, thermal paper width, and staff PINs.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isDemoMode ? (
              <button
                type="button"
                onClick={() => void onGoogleSignIn()}
                className="px-3.5 py-2 rounded-xl bg-[#138B67] text-white text-xs font-semibold cursor-pointer"
              >
                Connect Google Account
              </button>
            ) : (
              <span className="text-xs text-[#6B7280]">{userEmail}</span>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="px-3.5 py-2 rounded-xl border border-[#DDE5E2] bg-white text-xs font-semibold text-[#374151] hover:bg-[#F3F6F5] cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </header>

        {!canEdit && (
          <form
            onSubmit={handleUnlock}
            className="bg-white rounded-2xl border border-amber-200 p-4 flex flex-wrap items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#111827]">
                  Manager Approval Required to Modify Settings
                </p>
                <p className="text-xs text-[#6B7280]">
                  Enter Manager PIN (Demo: 9999) to edit tax rates, printer settings, or staff PINs.
                </p>
                {pinError && <p className="text-xs text-red-600 mt-1">{pinError}</p>}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="password"
                inputMode="numeric"
                aria-label="Manager PIN to unlock settings"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="Manager PIN"
                className="w-32 px-3 py-2 rounded-xl border border-[#DDE5E2] font-mono text-xs text-center focus:outline-none focus:border-[#138B67]"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#182220] text-white text-xs font-semibold cursor-pointer"
              >
                Unlock
              </button>
            </div>
          </form>
        )}

        {/* Store & Printer Preferences */}
        <form
          onSubmit={handleSaveSettings}
          className="bg-white rounded-2xl border border-[#EEF2F0] p-6 space-y-4"
        >
          <h2 className="font-display text-base font-bold text-[#111827]">
            Register, Tax &amp; Receipt Preferences
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-store-name" className="block text-xs font-medium text-[#374151] mb-1">
                Store Name
              </label>
              <input
                id="set-store-name"
                type="text"
                disabled={!canEdit}
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] text-sm disabled:bg-[#F8FAF9]"
              />
            </div>

            <div>
              <label htmlFor="set-register-name" className="block text-xs font-medium text-[#374151] mb-1">
                Default Register Name
              </label>
              <input
                id="set-register-name"
                type="text"
                disabled={!canEdit}
                value={registerName}
                onChange={(e) => setRegisterName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] text-sm disabled:bg-[#F8FAF9]"
              />
            </div>

            <div>
              <label htmlFor="set-tax-rate" className="block text-xs font-medium text-[#374151] mb-1">
                Sales Tax Rate (%)
              </label>
              <input
                id="set-tax-rate"
                type="number"
                step="0.01"
                min="0"
                max="50"
                disabled={!canEdit}
                value={taxRatePct}
                onChange={(e) => setTaxRatePct(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] font-mono text-sm tabular-nums disabled:bg-[#F8FAF9]"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-1">
                <label htmlFor="set-currency" className="block text-xs font-medium text-[#374151] mb-1">
                  Currency
                </label>
                <input
                  id="set-currency"
                  type="text"
                  maxLength={4}
                  disabled={!canEdit}
                  value={currencySymbol}
                  onChange={(e) => setCurrencySymbol(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] text-sm disabled:bg-[#F8FAF9]"
                />
              </div>
              <div className="col-span-2">
                <label htmlFor="set-paper-width" className="block text-xs font-medium text-[#374151] mb-1">
                  Receipt Paper
                </label>
                <select
                  id="set-paper-width"
                  disabled={!canEdit}
                  value={paperWidth}
                  onChange={(e) => setPaperWidth(e.target.value as '80mm' | '58mm')}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] text-sm bg-white disabled:bg-[#F8FAF9]"
                >
                  <option value="80mm">80mm Thermal</option>
                  <option value="58mm">58mm Compact</option>
                </select>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="set-receipt-header" className="block text-xs font-medium text-[#374151] mb-1">
                Receipt Header Line
              </label>
              <input
                id="set-receipt-header"
                type="text"
                maxLength={120}
                disabled={!canEdit}
                value={receiptHeader}
                onChange={(e) => setReceiptHeader(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] text-sm disabled:bg-[#F8FAF9]"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="set-receipt-footer" className="block text-xs font-medium text-[#374151] mb-1">
                Receipt Footer Message
              </label>
              <input
                id="set-receipt-footer"
                type="text"
                maxLength={160}
                disabled={!canEdit}
                value={receiptFooter}
                onChange={(e) => setReceiptFooter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] text-sm disabled:bg-[#F8FAF9]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#374151] cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={autoPrint}
                onChange={(e) => setAutoPrint(e.target.checked)}
                className="accent-[#138B67]"
              />
              Auto-open print dialog after checkout
            </label>

            {canEdit && (
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-[#138B67] hover:bg-[#0F7355] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Preferences'}
              </button>
            )}
          </div>

          {savedMsg && <p className="text-xs font-semibold text-[#138B67]">{savedMsg}</p>}
        </form>

        {/* Staff & PIN Roster */}
        <div className="bg-white rounded-2xl border border-[#EEF2F0] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#138B67]" />
            <h2 className="font-display text-base font-bold text-[#111827]">
              Cashier &amp; Manager PIN Roster
            </h2>
          </div>

          <div className="divide-y divide-[#EEF2F0] border border-[#EEF2F0] rounded-xl">
            {staff.map((m) => (
              <div key={m.id} className="px-4 py-3 flex items-center justify-between text-xs">
                <div>
                  <p className="font-semibold text-[#111827]">{m.name}</p>
                  <p className="text-[#6B7280] capitalize">
                    {m.role} · Badge {m.badgeCode} · PIN {canEdit ? m.pin : '••••'}
                  </p>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => void onSaveStaffMember({ ...m, active: !m.active }, false)}
                    className={`px-3 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                      m.active
                        ? 'border-[#138B67]/30 text-[#138B67] bg-[#E8F5F0]'
                        : 'border-[#E5EAE8] text-[#6B7280]'
                    }`}
                  >
                    {m.active ? 'Active' : 'Inactive'}
                  </button>
                )}
              </div>
            ))}
          </div>

          {canEdit && (
            <form onSubmit={handleAddStaff} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 pt-2">
              <input
                type="text"
                required
                placeholder="Staff Name"
                value={newStaffName}
                onChange={(e) => setNewStaffName(e.target.value)}
                className="sm:col-span-2 px-3 py-2 rounded-xl border border-[#DDE5E2] text-xs"
              />
              <input
                type="text"
                placeholder="Badge (VND-102)"
                value={newStaffBadge}
                onChange={(e) => setNewStaffBadge(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#DDE5E2] text-xs font-mono"
              />
              <input
                type="text"
                inputMode="numeric"
                required
                minLength={4}
                maxLength={6}
                placeholder="4-6 digit PIN"
                value={newStaffPin}
                onChange={(e) => setNewStaffPin(e.target.value.replace(/\D/g, ''))}
                className="px-3 py-2 rounded-xl border border-[#DDE5E2] text-xs font-mono"
              />
              <div className="flex gap-2">
                <select
                  value={newStaffRole}
                  onChange={(e) => setNewStaffRole(e.target.value as StaffRole)}
                  className="px-2 py-2 rounded-xl border border-[#DDE5E2] text-xs bg-white"
                >
                  <option value="cashier">Cashier</option>
                  <option value="manager">Manager</option>
                </select>
                <button
                  type="submit"
                  aria-label="Add staff member"
                  className="px-3 py-2 rounded-xl bg-[#138B67] text-white text-xs font-semibold inline-flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
