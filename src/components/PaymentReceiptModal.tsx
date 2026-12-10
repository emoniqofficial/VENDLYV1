import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Download,
  Mail,
  Plus,
  Printer,
  QrCode,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type {
  OrderRecord,
  PaymentAllocation,
  PaymentMethod,
  StoreProfile,
} from '../types/pos';
import {
  calculateCashChange,
  formatCurrency,
  roundCents,
  validatePaymentAllocations,
} from '../utils/posMath';
import { downloadReceiptText } from '../utils/receiptExport';

interface PaymentReceiptModalProps {
  store: StoreProfile;
  totalDue: number;
  initialMethod: PaymentMethod;
  initialSplitMode: boolean;
  completedOrder: OrderRecord | null;
  onClose: () => void;
  onConfirmPayment: (payments: PaymentAllocation[], customerEmail: string) => Promise<void>;
  onSendReceiptEmail: (orderId: string, email: string) => Promise<void>;
  onStartNewOrder: () => void;
}

export function PaymentReceiptModal({
  store,
  totalDue,
  initialMethod,
  initialSplitMode,
  completedOrder,
  onClose,
  onConfirmPayment,
  onSendReceiptEmail,
  onStartNewOrder,
}: PaymentReceiptModalProps) {
  const sym = store.currencySymbol || '$';
  const [splitMode, setSplitMode] = useState(initialSplitMode);
  const [method, setMethod] = useState<PaymentMethod>(initialMethod);
  const [cashTenderedInput, setCashTenderedInput] = useState<string>(totalDue.toFixed(2));
  const [cardRef, setCardRef] = useState('VISA •••• 4821');
  const [walletRef, setWalletRef] = useState('Apple Pay · QR-920');

  const [splitRows, setSplitRows] = useState<
    { id: string; method: PaymentMethod; amount: string; tendered: string }[]
  >([
    {
      id: 'sp-1',
      method: 'cash',
      amount: roundCents(totalDue / 2).toFixed(2),
      tendered: roundCents(totalDue / 2).toFixed(2),
    },
    {
      id: 'sp-2',
      method: 'card',
      amount: roundCents(totalDue - roundCents(totalDue / 2)).toFixed(2),
      tendered: roundCents(totalDue - roundCents(totalDue / 2)).toFixed(2),
    },
  ]);

  const [customerEmail, setCustomerEmail] = useState('');
  const [emailSentMsg, setEmailSentMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const cashCalc = useMemo(() => {
    const tendered = Number.parseFloat(cashTenderedInput) || 0;
    return calculateCashChange(totalDue, tendered);
  }, [totalDue, cashTenderedInput]);

  const builtAllocations = useMemo((): PaymentAllocation[] => {
    if (!splitMode) {
      if (method === 'cash') {
        const tendered = roundCents(Number.parseFloat(cashTenderedInput) || 0);
        const change = calculateCashChange(totalDue, tendered).changeDue;
        return [{ method: 'cash', amount: roundCents(totalDue), tendered, change }];
      }
      if (method === 'card') {
        return [
          {
            method: 'card',
            amount: roundCents(totalDue),
            tendered: roundCents(totalDue),
            change: 0,
            reference: cardRef.trim() || 'Card Terminal',
          },
        ];
      }
      return [
        {
          method: 'ewallet',
          amount: roundCents(totalDue),
          tendered: roundCents(totalDue),
          change: 0,
          reference: walletRef.trim() || 'QR E-Wallet',
        },
      ];
    }

    return splitRows.map((r) => {
      const amt = roundCents(Number.parseFloat(r.amount) || 0);
      const tend = r.method === 'cash' ? roundCents(Number.parseFloat(r.tendered) || amt) : amt;
      const chg = r.method === 'cash' ? calculateCashChange(amt, tend).changeDue : 0;
      return {
        method: r.method,
        amount: amt,
        tendered: tend,
        change: chg,
        reference: r.method === 'card' ? cardRef : r.method === 'ewallet' ? walletRef : undefined,
      };
    });
  }, [splitMode, method, cashTenderedInput, totalDue, cardRef, walletRef, splitRows]);

  const validation = useMemo(
    () => validatePaymentAllocations(builtAllocations, totalDue),
    [builtAllocations, totalDue],
  );

  const handleComplete = async () => {
    setError(null);
    if (!validation.valid) {
      setError(validation.error || 'Please check payment amounts.');
      return;
    }
    setSubmitting(true);
    try {
      await onConfirmPayment(builtAllocations, customerEmail.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completedOrder || !customerEmail.trim()) return;
    await onSendReceiptEmail(completedOrder.id, customerEmail.trim());
    setEmailSentMsg(`Receipt logged for ${customerEmail.trim()}`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={completedOrder ? 'Order Confirmation & Receipt' : 'Checkout & Payment'}
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-2xl bg-white rounded-3xl border border-[#E5EAE8] shadow-xl overflow-hidden my-auto">
        {!completedOrder ? (
          /* PAYMENT COLLECTION SCREEN */
          <div>
            <div className="px-6 py-4 border-b border-[#EEF2F0] flex items-center justify-between bg-[#F8FAF9]">
              <div>
                <h2 className="font-display text-lg font-bold text-[#111827]">
                  Collect Payment
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Total Due:{' '}
                  <span className="font-bold text-[#138B67] tabular-nums">
                    {formatCurrency(totalDue, sym)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cancel checkout"
                className="w-9 h-9 rounded-xl border border-[#E5EAE8] bg-white flex items-center justify-center text-[#6B7280] hover:text-[#111827] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Single vs Split Toggle */}
              <div className="flex items-center justify-between gap-3">
                <div className="grid grid-cols-3 gap-2 flex-1">
                  {(
                    [
                      { id: 'cash', label: 'Cash', icon: Wallet },
                      { id: 'card', label: 'Debit / Card', icon: CreditCard },
                      { id: 'ewallet', label: 'QR / E-Wallet', icon: QrCode },
                    ] as const
                  ).map((pm) => {
                    const Icon = pm.icon;
                    const active = !splitMode && method === pm.id;
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => {
                          setSplitMode(false);
                          setMethod(pm.id);
                          setError(null);
                        }}
                        className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#182220] text-white'
                            : 'bg-white border border-[#DDE5E2] text-[#374151] hover:border-[#182220]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{pm.label}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setSplitMode((v) => !v)}
                  className={`py-2.5 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    splitMode
                      ? 'bg-[#138B67] text-white'
                      : 'border border-[#DDE5E2] text-[#138B67] hover:bg-[#E8F5F0]'
                  }`}
                >
                  {splitMode ? 'Split Mode' : 'Split Tender'}
                </button>
              </div>

              {/* Single Payment Details */}
              {!splitMode && method === 'cash' && (
                <div className="p-4 rounded-2xl bg-[#F8FAF9] border border-[#E5EAE8] space-y-4">
                  <div>
                    <label
                      htmlFor="cash-tendered-input"
                      className="block text-xs font-semibold text-[#374151] mb-1.5"
                    >
                      Cash Tendered ({sym})
                    </label>
                    <input
                      id="cash-tendered-input"
                      type="number"
                      step="0.01"
                      min="0"
                      value={cashTenderedInput}
                      onChange={(e) => setCashTenderedInput(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-[#DDE5E2] bg-white text-xl font-bold font-mono tabular-nums text-[#111827] focus:outline-none focus:border-[#138B67]"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setCashTenderedInput(totalDue.toFixed(2))}
                      className="px-3 py-1.5 rounded-lg bg-white border border-[#DDE5E2] text-xs font-semibold text-[#111827] hover:border-[#138B67] cursor-pointer"
                    >
                      Exact ({formatCurrency(totalDue, sym)})
                    </button>
                    {[20, 50, 100].map((bill) => (
                      <button
                        key={bill}
                        type="button"
                        onClick={() => setCashTenderedInput(bill.toFixed(2))}
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#DDE5E2] text-xs font-semibold text-[#111827] hover:border-[#138B67] tabular-nums cursor-pointer"
                      >
                        {sym}
                        {bill}
                      </button>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-[#E5EAE8] flex items-center justify-between">
                    <span className="text-sm font-medium text-[#374151]">
                      {cashCalc.isCovered ? 'Change Due to Customer' : 'Remaining Due'}
                    </span>
                    <span
                      data-testid="cash-change-due"
                      className={`font-display text-xl font-bold tabular-nums ${
                        cashCalc.isCovered ? 'text-[#138B67]' : 'text-red-600'
                      }`}
                    >
                      {formatCurrency(
                        cashCalc.isCovered ? cashCalc.changeDue : cashCalc.remainingDue,
                        sym,
                      )}
                    </span>
                  </div>
                </div>
              )}

              {!splitMode && method === 'card' && (
                <div className="p-4 rounded-2xl bg-[#F8FAF9] border border-[#E5EAE8] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#111827]">
                      Debit / Credit Card Terminal
                    </span>
                    <span className="text-sm font-bold text-[#138B67] tabular-nums">
                      {formatCurrency(totalDue, sym)}
                    </span>
                  </div>
                  <div>
                    <label
                      htmlFor="card-reference-input"
                      className="block text-xs font-medium text-[#374151] mb-1"
                    >
                      Card Last 4 / Auth Reference
                    </label>
                    <input
                      id="card-reference-input"
                      type="text"
                      value={cardRef}
                      onChange={(e) => setCardRef(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] bg-white text-sm font-mono focus:outline-none focus:border-[#138B67]"
                    />
                  </div>
                </div>
              )}

              {!splitMode && method === 'ewallet' && (
                <div className="p-4 rounded-2xl bg-[#F8FAF9] border border-[#E5EAE8] flex flex-col sm:flex-row items-center gap-4">
                  <div className="w-24 h-24 rounded-2xl bg-white border border-[#E5EAE8] flex items-center justify-center shrink-0">
                    <QrCode className="w-16 h-16 text-[#182220]" />
                  </div>
                  <div className="flex-1 w-full space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#111827]">
                        Scan QR / Tap E-Wallet
                      </span>
                      <span className="text-sm font-bold text-[#138B67] tabular-nums">
                        {formatCurrency(totalDue, sym)}
                      </span>
                    </div>
                    <input
                      type="text"
                      aria-label="E-Wallet reference"
                      value={walletRef}
                      onChange={(e) => setWalletRef(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] bg-white text-xs font-mono focus:outline-none focus:border-[#138B67]"
                    />
                  </div>
                </div>
              )}

              {/* Split Payment Builder */}
              {splitMode && (
                <div className="p-4 rounded-2xl bg-[#F8FAF9] border border-[#E5EAE8] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#111827]">
                      Split Payments (up to 4 tenders)
                    </span>
                    {splitRows.length < 4 && (
                      <button
                        type="button"
                        onClick={() =>
                          setSplitRows((prev) => [
                            ...prev,
                            {
                              id: `sp-${Date.now()}`,
                              method: 'ewallet',
                              amount: '0.00',
                              tendered: '0.00',
                            },
                          ])
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#138B67] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Tender
                      </button>
                    )}
                  </div>

                  {splitRows.map((row, idx) => (
                    <div key={row.id} className="grid grid-cols-12 gap-2 items-center">
                      <select
                        aria-label={`Split payment ${idx + 1} method`}
                        value={row.method}
                        onChange={(e) => {
                          const nextMethod = e.target.value as PaymentMethod;
                          setSplitRows((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, method: nextMethod } : r)),
                          );
                        }}
                        className="col-span-4 px-2.5 py-2 rounded-xl border border-[#DDE5E2] bg-white text-xs font-semibold"
                      >
                        <option value="cash">Cash</option>
                        <option value="card">Card</option>
                        <option value="ewallet">E-Wallet</option>
                      </select>

                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        aria-label={`Split payment ${idx + 1} amount`}
                        value={row.amount}
                        onChange={(e) =>
                          setSplitRows((prev) =>
                            prev.map((r) =>
                              r.id === row.id
                                ? {
                                    ...r,
                                    amount: e.target.value,
                                    tendered: r.method === 'cash' ? e.target.value : r.tendered,
                                  }
                                : r,
                            ),
                          )
                        }
                        className="col-span-3 px-2.5 py-2 rounded-xl border border-[#DDE5E2] bg-white text-xs font-mono tabular-nums"
                        placeholder="Amount"
                      />

                      {row.method === 'cash' ? (
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          aria-label={`Split payment ${idx + 1} cash tendered`}
                          value={row.tendered}
                          onChange={(e) =>
                            setSplitRows((prev) =>
                              prev.map((r) => (r.id === row.id ? { ...r, tendered: e.target.value } : r)),
                            )
                          }
                          className="col-span-4 px-2.5 py-2 rounded-xl border border-[#DDE5E2] bg-white text-xs font-mono tabular-nums"
                          placeholder="Tendered"
                        />
                      ) : (
                        <div className="col-span-4 text-[11px] text-[#6B7280] px-2">Exact charge</div>
                      )}

                      <button
                        type="button"
                        disabled={splitRows.length <= 1}
                        onClick={() =>
                          setSplitRows((prev) => prev.filter((r) => r.id !== row.id))
                        }
                        aria-label={`Remove split row ${idx + 1}`}
                        className="col-span-1 text-[#9CA3AF] hover:text-red-600 disabled:opacity-30 cursor-pointer flex justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}

                  <div className="pt-2 border-t border-[#E5EAE8] flex items-center justify-between text-xs">
                    <span className="text-[#6B7280]">Allocated Total</span>
                    <span className="font-bold text-[#111827] tabular-nums">
                      {formatCurrency(validation.totalPaid, sym)} / {formatCurrency(totalDue, sym)}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="checkout-email-input"
                  className="block text-xs font-medium text-[#374151] mb-1"
                >
                  Customer Email (optional for receipt)
                </label>
                <input
                  id="checkout-email-input"
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="customer@example.com"
                  className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] text-sm focus:outline-none focus:border-[#138B67]"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700"
                >
                  {error}
                </div>
              )}

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-3 rounded-xl border border-[#DDE5E2] text-sm font-semibold text-[#374151] hover:bg-[#F8FAF9] cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => void handleComplete()}
                  disabled={submitting || !validation.valid}
                  className="flex-1 py-3 px-4 rounded-xl bg-[#138B67] hover:bg-[#0F7355] disabled:opacity-45 text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  {submitting
                    ? 'Processing Payment...'
                    : `Complete Payment (${formatCurrency(totalDue, sym)})`}
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* ORDER COMPLETION & RECEIPT SCREEN */
          <div className="p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#E8F5F0] text-[#138B67] flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-[#111827]">
                    Order {completedOrder.orderNumber} Complete
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    Total Paid:{' '}
                    <span className="font-semibold text-[#111827] tabular-nums">
                      {formatCurrency(completedOrder.total, sym)}
                    </span>
                    {completedOrder.payments.some((p) => p.change > 0) && (
                      <>
                        {' · Change Due: '}
                        <span className="font-bold text-[#138B67] tabular-nums">
                          {formatCurrency(
                            completedOrder.payments.reduce((acc, p) => acc + (p.change || 0), 0),
                            sym,
                          )}
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>
            </div>

            {/* Printable Thermal Receipt Preview */}
            <div
              id="vendly-printable-receipt"
              className={`mx-auto bg-[#FBFDFC] border border-[#E5EAE8] rounded-2xl p-5 font-mono text-xs text-[#111827] space-y-2 ${
                store.printerPaperWidth === '58mm' ? 'max-w-[290px]' : 'max-w-md'
              }`}
            >
              <div className="text-center border-b border-dashed border-[#D1D5DB] pb-2">
                <p className="font-bold text-sm">{store.storeName}</p>
                {store.receiptHeader && <p className="text-[11px] text-[#6B7280]">{store.receiptHeader}</p>}
                <p className="text-[11px] text-[#6B7280] mt-1">
                  {completedOrder.orderNumber} · {new Date(completedOrder.createdAt).toLocaleString()}
                </p>
                <p className="text-[11px] text-[#6B7280]">
                  Cashier: {completedOrder.cashierName} · {completedOrder.fulfillmentType.replace('_', ' ').toUpperCase()}
                </p>
              </div>

              <div className="space-y-1 border-b border-dashed border-[#D1D5DB] pb-2">
                {completedOrder.items.map((item) => (
                  <div key={item.itemId} className="flex justify-between gap-2">
                    <span className="truncate">
                      {item.qty}x {item.name}
                    </span>
                    <span className="tabular-nums shrink-0">
                      {formatCurrency(item.unitPrice * item.qty, sym)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-1 border-b border-dashed border-[#D1D5DB] pb-2">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatCurrency(completedOrder.subtotal, sym)}</span>
                </div>
                {completedOrder.discountAmount > 0 && (
                  <div className="flex justify-between">
                    <span>Discount</span>
                    <span className="tabular-nums">
                      -{formatCurrency(completedOrder.discountAmount, sym)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Tax ({(completedOrder.taxRate * 100).toFixed(2)}%)</span>
                  <span className="tabular-nums">{formatCurrency(completedOrder.taxAmount, sym)}</span>
                </div>
                <div className="flex justify-between font-bold text-sm pt-1">
                  <span>TOTAL</span>
                  <span className="tabular-nums">{formatCurrency(completedOrder.total, sym)}</span>
                </div>
              </div>

              <div className="space-y-1 text-[11px]">
                {completedOrder.payments.map((p, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span className="uppercase">{p.method}</span>
                    <span className="tabular-nums">
                      {formatCurrency(p.tendered, sym)}
                      {p.change > 0 ? ` (Chg ${formatCurrency(p.change, sym)})` : ''}
                    </span>
                  </div>
                ))}
              </div>

              {store.receiptFooter && (
                <p className="text-center text-[11px] text-[#6B7280] pt-2 border-t border-dashed border-[#D1D5DB]">
                  {store.receiptFooter}
                </p>
              )}
            </div>

            {/* Print, Download, Email Actions */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="py-2.5 px-4 rounded-xl border border-[#DDE5E2] bg-white hover:bg-[#F8FAF9] text-xs font-semibold text-[#111827] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Print Receipt
              </button>
              <button
                type="button"
                onClick={() => downloadReceiptText(completedOrder, store)}
                className="py-2.5 px-4 rounded-xl border border-[#DDE5E2] bg-white hover:bg-[#F8FAF9] text-xs font-semibold text-[#111827] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" /> Download .txt
              </button>
            </div>

            <form onSubmit={handleEmailReceipt} className="flex gap-2">
              <input
                type="email"
                aria-label="Send receipt to email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder={completedOrder.customerEmail || 'Email receipt to customer...'}
                className="flex-1 px-3 py-2 rounded-xl border border-[#DDE5E2] text-xs focus:outline-none focus:border-[#138B67]"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#182220] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" /> Save &amp; Email
              </button>
            </form>
            {emailSentMsg && <p className="text-xs font-medium text-[#138B67]">{emailSentMsg}</p>}

            <button
              type="button"
              onClick={onStartNewOrder}
              className="w-full py-3 px-4 rounded-xl bg-[#138B67] hover:bg-[#0F7355] text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              Start New Order
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
