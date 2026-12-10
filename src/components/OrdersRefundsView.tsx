import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  KeyRound,
  Printer,
  RotateCcw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import type {
  OrderRecord,
  OrderStatus,
  StaffMember,
  StoreProfile,
} from '../types/pos';
import {
  calculateRefundOutcome,
  formatCurrency,
  requiresManagerPinForRefundOrVoid,
} from '../utils/posMath';
import { downloadReceiptText } from '../utils/receiptExport';

interface OrdersRefundsViewProps {
  store: StoreProfile;
  orders: OrderRecord[];
  staff: StaffMember[];
  activeStaff: StaffMember;
  onProcessRefundOrVoid: (
    order: OrderRecord,
    refundAmount: number,
    isVoid: boolean,
    reason: string,
    approvedBy: string,
  ) => Promise<void>;
}

const STATUS_LABELS: Record<OrderStatus, { label: string; tone: string }> = {
  completed: { label: 'Completed', tone: 'text-[#138B67]' },
  partially_refunded: { label: 'Partial Refund', tone: 'text-amber-700' },
  refunded: { label: 'Refunded', tone: 'text-red-700' },
  voided: { label: 'Voided', tone: 'text-[#6B7280]' },
};

export function OrdersRefundsView({
  store,
  orders,
  staff,
  activeStaff,
  onProcessRefundOrVoid,
}: OrdersRefundsViewProps) {
  const sym = store.currencySymbol || '$';
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d'>('all');
  const [selectedOrderId, setSelectedOrderId] = useState<string>(orders[0]?.id || '');

  const [refundAmountInput, setRefundAmountInput] = useState('');
  const [refundReason, setRefundReason] = useState('Customer requested return');
  const [managerModalAction, setManagerModalAction] = useState<{
    isVoid: boolean;
    amount: number;
  } | null>(null);
  const [managerPinInput, setManagerPinInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    return orders.filter((ord) => {
      if (statusFilter !== 'all' && ord.status !== statusFilter) return false;
      const createdMs = new Date(ord.createdAt).getTime();
      if (dateFilter === 'today' && createdMs < startOfToday.getTime()) return false;
      if (dateFilter === '7d' && createdMs < now - 7 * 86400000) return false;
      if (!q) return true;
      return (
        ord.orderNumber.toLowerCase().includes(q) ||
        ord.cashierName.toLowerCase().includes(q) ||
        ord.customerEmail.toLowerCase().includes(q) ||
        ord.items.some((i) => i.name.toLowerCase().includes(q))
      );
    });
  }, [orders, searchQuery, statusFilter, dateFilter]);

  const selectedOrder =
    filteredOrders.find((o) => o.id === selectedOrderId) || filteredOrders[0] || null;

  const remainingRefundable = selectedOrder
    ? Math.max(0, Number((selectedOrder.total - selectedOrder.refundedAmount).toFixed(2)))
    : 0;

  const executeRefundOrVoid = async (isVoid: boolean, amount: number, approvedBy: string) => {
    if (!selectedOrder) return;
    setError(null);
    setActionMsg(null);
    setSubmitting(true);
    try {
      await onProcessRefundOrVoid(
        selectedOrder,
        amount,
        isVoid,
        refundReason.trim() || (isVoid ? 'Order voided' : 'Item refund'),
        approvedBy,
      );
      setActionMsg(
        isVoid
          ? `Order ${selectedOrder.orderNumber} voided (approved by ${approvedBy}).`
          : `Refund of ${formatCurrency(amount, sym)} processed for ${selectedOrder.orderNumber}.`,
      );
      setRefundAmountInput('');
      setManagerModalAction(null);
      setManagerPinInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process refund.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTriggerRefundOrVoid = async (isVoid: boolean) => {
    if (!selectedOrder) return;
    setError(null);
    setActionMsg(null);

    const parsedAmount = isVoid
      ? selectedOrder.total
      : Number.parseFloat(refundAmountInput || remainingRefundable.toFixed(2));

    const outcome = calculateRefundOutcome(selectedOrder, parsedAmount, isVoid);
    if (!outcome.valid) {
      setError(outcome.error || 'Invalid refund request.');
      return;
    }

    if (requiresManagerPinForRefundOrVoid(activeStaff.role)) {
      setManagerModalAction({ isVoid, amount: parsedAmount });
      setManagerPinInput('');
      return;
    }

    await executeRefundOrVoid(isVoid, parsedAmount, activeStaff.name);
  };

  const handleManagerPinConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managerModalAction) return;
    const manager = staff.find(
      (s) => s.active && s.role === 'manager' && s.pin === managerPinInput.trim(),
    );
    if (!manager) {
      setError('Invalid Manager PIN. Demo Manager PIN is 9999.');
      return;
    }
    await executeRefundOrVoid(managerModalAction.isVoid, managerModalAction.amount, manager.name);
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#F8FAF9] h-full overflow-hidden pb-20 md:pb-0">
      {/* Header & Filters */}
      <header className="px-6 py-5 bg-white border-b border-[#EEF2F0] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-[#111827]">
            Orders &amp; Refunds Lookup
          </h1>
          <p className="text-xs text-[#6B7280]">
            Search receipts, inspect tenders, and process partial/full refunds or voids.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Search orders by receipt number or item"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ORD-#, item, cashier..."
              className="pl-9 pr-3 py-2 rounded-xl border border-[#DDE5E2] bg-[#F8FAF9] text-xs w-56 focus:outline-none focus:border-[#138B67]"
            />
          </div>

          <select
            aria-label="Filter orders by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
            className="px-3 py-2 rounded-xl border border-[#DDE5E2] bg-white text-xs font-semibold text-[#374151]"
          >
            <option value="all">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="partially_refunded">Partial Refund</option>
            <option value="refunded">Refunded</option>
            <option value="voided">Voided</option>
          </select>

          <select
            aria-label="Filter orders by date range"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as 'all' | 'today' | '7d')}
            className="px-3 py-2 rounded-xl border border-[#DDE5E2] bg-white text-xs font-semibold text-[#374151]"
          >
            <option value="all">All Dates</option>
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
          </select>
        </div>
      </header>

      {/* Master-Detail Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-y-auto lg:overflow-hidden">
        {/* Orders List */}
        <div className="lg:col-span-5 xl:col-span-4 border-b lg:border-b-0 lg:border-r border-[#EEF2F0] bg-white max-h-[280px] lg:max-h-none overflow-y-auto divide-y divide-[#EEF2F0]">
          {filteredOrders.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold text-[#111827]">No orders match your filter</p>
              <p className="text-xs text-[#6B7280] mt-1">
                Complete a checkout or clear the status/date filters above.
              </p>
            </div>
          ) : (
            filteredOrders.map((ord) => {
              const active = selectedOrder?.id === ord.id;
              const statusMeta = STATUS_LABELS[ord.status];
              return (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => {
                    setSelectedOrderId(ord.id);
                    setError(null);
                    setActionMsg(null);
                  }}
                  className={`w-full text-left px-5 py-4 transition-colors cursor-pointer ${
                    active ? 'bg-[#E8F5F0]/60' : 'hover:bg-[#F8FAF9]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-mono text-xs font-bold text-[#111827]">
                      {ord.orderNumber}
                    </span>
                    <span className="font-display text-sm font-bold text-[#111827] tabular-nums">
                      {formatCurrency(ord.total, sym)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#6B7280] truncate">
                      {new Date(ord.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      · {ord.cashierName}
                    </span>
                    <span className={`font-semibold ${statusMeta.tone}`}>{statusMeta.label}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Order Detail & Refund Panel */}
        <div className="lg:col-span-7 xl:col-span-8 overflow-y-auto p-6">
          {!selectedOrder ? (
            <div className="bg-white rounded-2xl border border-[#EEF2F0] p-10 text-center text-sm text-[#6B7280]">
              Select an order on the left to inspect receipt details or process a refund.
            </div>
          ) : (
            <div className="max-w-2xl mx-auto space-y-5">
              <div className="bg-white rounded-2xl border border-[#EEF2F0] p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#EEF2F0]">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="font-display text-lg font-bold text-[#111827]">
                        {selectedOrder.orderNumber}
                      </h2>
                      <span
                        className={`text-xs font-semibold ${
                          STATUS_LABELS[selectedOrder.status].tone
                        }`}
                      >
                        {STATUS_LABELS[selectedOrder.status].label}
                      </span>
                    </div>
                    <p className="text-xs text-[#6B7280] mt-1">
                      {new Date(selectedOrder.createdAt).toLocaleString()} · Cashier:{' '}
                      {selectedOrder.cashierName} ·{' '}
                      {selectedOrder.fulfillmentType.replace('_', ' ')}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => downloadReceiptText(selectedOrder, store)}
                      className="px-3 py-1.5 rounded-xl border border-[#DDE5E2] bg-white hover:bg-[#F8FAF9] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Receipt .txt
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-3 py-1.5 rounded-xl border border-[#DDE5E2] bg-white hover:bg-[#F8FAF9] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> Print
                    </button>
                  </div>
                </div>

                {/* Items Table */}
                <div className="py-4 space-y-2 border-b border-[#EEF2F0]">
                  {selectedOrder.items.map((item) => (
                    <div
                      key={item.itemId}
                      className="flex items-center justify-between text-sm py-1"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-[#111827]">
                          {item.qty}x {item.name}
                        </span>
                        <span className="text-xs text-[#6B7280] ml-2">({item.sku})</span>
                      </div>
                      <span className="font-mono font-semibold text-[#111827] tabular-nums">
                        {formatCurrency(item.unitPrice * item.qty, sym)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Totals & Payments */}
                <div className="py-4 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[#6B7280]">
                      <span>Subtotal</span>
                      <span className="font-semibold text-[#111827] tabular-nums">
                        {formatCurrency(selectedOrder.subtotal, sym)}
                      </span>
                    </div>
                    {selectedOrder.discountAmount > 0 && (
                      <div className="flex justify-between text-[#6B7280]">
                        <span>Discount</span>
                        <span className="font-semibold text-red-600 tabular-nums">
                          -{formatCurrency(selectedOrder.discountAmount, sym)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-[#6B7280]">
                      <span>Tax ({(selectedOrder.taxRate * 100).toFixed(2)}%)</span>
                      <span className="font-semibold text-[#111827] tabular-nums">
                        {formatCurrency(selectedOrder.taxAmount, sym)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm font-bold text-[#111827] pt-1 border-t border-[#EEF2F0]">
                      <span>Order Total</span>
                      <span className="tabular-nums">{formatCurrency(selectedOrder.total, sym)}</span>
                    </div>
                    {selectedOrder.refundedAmount > 0 && (
                      <div className="flex justify-between text-xs font-semibold text-red-600">
                        <span>Refunded / Voided</span>
                        <span className="tabular-nums">
                          -{formatCurrency(selectedOrder.refundedAmount, sym)}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 bg-[#F8FAF9] rounded-xl p-3.5 border border-[#EEF2F0]">
                    <p className="font-semibold text-[#111827]">Payment Tenders</p>
                    {selectedOrder.payments.map((p, idx) => (
                      <div key={idx} className="flex justify-between text-[#374151]">
                        <span className="uppercase font-medium">
                          {p.method} {p.reference ? `· ${p.reference}` : ''}
                        </span>
                        <span className="font-mono font-semibold tabular-nums">
                          {formatCurrency(p.amount, sym)}
                        </span>
                      </div>
                    ))}
                    {selectedOrder.orderNote && (
                      <p className="text-[#6B7280] pt-1 border-t border-[#E5EAE8]">
                        Note: {selectedOrder.orderNote}
                      </p>
                    )}
                    {selectedOrder.approvedBy && (
                      <p className="text-[#6B7280]">
                        Adjustment Approved By: {selectedOrder.approvedBy} ({selectedOrder.refundReason})
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Refund & Void Controls */}
              {selectedOrder.status !== 'refunded' && selectedOrder.status !== 'voided' && (
                <div className="bg-white rounded-2xl border border-[#EEF2F0] p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-display text-base font-bold text-[#111827]">
                        Process Refund or Void
                      </h3>
                      <p className="text-xs text-[#6B7280]">
                        Refundable Balance:{' '}
                        <span className="font-semibold text-[#111827] tabular-nums">
                          {formatCurrency(remainingRefundable, sym)}
                        </span>
                        {requiresManagerPinForRefundOrVoid(activeStaff.role) &&
                          ' · Requires Manager PIN (9999)'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="refund-amount-input"
                        className="block text-xs font-medium text-[#374151] mb-1"
                      >
                        Refund Amount ({sym})
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="refund-amount-input"
                          type="number"
                          step="0.01"
                          min="0.01"
                          max={remainingRefundable}
                          value={refundAmountInput}
                          onChange={(e) => setRefundAmountInput(e.target.value)}
                          placeholder={remainingRefundable.toFixed(2)}
                          className="flex-1 px-3 py-2 rounded-xl border border-[#DDE5E2] font-mono text-sm tabular-nums focus:outline-none focus:border-[#138B67]"
                        />
                        <button
                          type="button"
                          onClick={() => setRefundAmountInput(remainingRefundable.toFixed(2))}
                          className="px-3 py-2 rounded-xl border border-[#DDE5E2] text-xs font-semibold text-[#374151] hover:bg-[#F8FAF9] cursor-pointer"
                        >
                          Full
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="refund-reason-input"
                        className="block text-xs font-medium text-[#374151] mb-1"
                      >
                        Reason
                      </label>
                      <input
                        id="refund-reason-input"
                        type="text"
                        maxLength={200}
                        value={refundReason}
                        onChange={(e) => setRefundReason(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] text-sm focus:outline-none focus:border-[#138B67]"
                      />
                    </div>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  {actionMsg && (
                    <div className="p-3 rounded-xl bg-[#E8F5F0] border border-[#138B67]/25 text-xs font-semibold text-[#0F6E51]">
                      {actionMsg}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleTriggerRefundOrVoid(false)}
                      className="px-4 py-2.5 rounded-xl bg-[#182220] hover:bg-black text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Issue Refund
                    </button>

                    {selectedOrder.status === 'completed' && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleTriggerRefundOrVoid(true)}
                        className="px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" /> Void Order
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Manager Approval PIN Modal */}
      {managerModalAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Manager Approval Required"
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleManagerPinConfirm}
            className="w-full max-w-sm bg-white rounded-2xl border border-[#E5EAE8] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#111827]">
                  Manager Approval Required
                </h3>
                <p className="text-xs text-[#6B7280]">
                  Enter a manager PIN (Demo: 9999) to authorize this{' '}
                  {managerModalAction.isVoid ? 'void' : 'refund'}.
                </p>
              </div>
            </div>

            <input
              type="password"
              inputMode="numeric"
              autoFocus
              aria-label="Manager approval PIN"
              value={managerPinInput}
              onChange={(e) => {
                setManagerPinInput(e.target.value.replace(/\D/g, ''));
                setError(null);
              }}
              placeholder="Manager PIN"
              className="w-full px-3 py-2.5 rounded-xl border border-[#DDE5E2] text-center font-mono text-lg tracking-[0.4em] placeholder:tracking-normal placeholder:font-sans placeholder:text-sm focus:outline-none focus:border-[#138B67]"
            />

            {error && <p className="text-xs text-red-600">{error}</p>}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setManagerModalAction(null);
                  setError(null);
                }}
                className="flex-1 py-2.5 rounded-xl border border-[#DDE5E2] text-xs font-semibold text-[#374151] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2.5 rounded-xl bg-[#138B67] text-white text-xs font-semibold cursor-pointer"
              >
                {submitting ? 'Approving...' : 'Authorize'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
