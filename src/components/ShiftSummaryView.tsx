import { useMemo, useState } from 'react';
import { Calculator, CheckCircle2, Lock, Printer } from 'lucide-react';
import type { RegisterShift, StoreProfile } from '../types/pos';
import { calculateShiftCloseSummary, formatCurrency, roundCents } from '../utils/posMath';

interface ShiftSummaryViewProps {
  store: StoreProfile;
  activeShift: RegisterShift | null;
  shifts: RegisterShift[];
  onCloseShift: (shiftId: string, countedCash: number, closeNotes: string) => Promise<void>;
  onRequestOpenNewShift: () => void;
}

const DENOMINATIONS = [
  { label: '$100 Bills', value: 100 },
  { label: '$50 Bills', value: 50 },
  { label: '$20 Bills', value: 20 },
  { label: '$10 Bills', value: 10 },
  { label: '$5 Bills', value: 5 },
  { label: '$1 Bills', value: 1 },
  { label: 'Coins ($)', value: 1, isAmount: true },
];

export function ShiftSummaryView({
  store,
  activeShift,
  shifts,
  onCloseShift,
  onRequestOpenNewShift,
}: ShiftSummaryViewProps) {
  const sym = store.currencySymbol || '$';
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [manualCountInput, setManualCountInput] = useState('');
  const [closeNotes, setCloseNotes] = useState('');
  const [justClosedReport, setJustClosedReport] = useState<RegisterShift | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const denominationTotal = useMemo(() => {
    let total = 0;
    for (const d of DENOMINATIONS) {
      const raw = Number.parseFloat(counts[d.label] || '0') || 0;
      total += d.isAmount ? raw : raw * d.value;
    }
    return roundCents(total);
  }, [counts]);

  const effectiveCountedCash =
    manualCountInput.trim() !== ''
      ? roundCents(Math.max(0, Number.parseFloat(manualCountInput) || 0))
      : denominationTotal > 0
        ? denominationTotal
        : activeShift?.expectedCash || 0;

  const summary = useMemo(() => {
    if (!activeShift) return null;
    return calculateShiftCloseSummary(activeShift, effectiveCountedCash);
  }, [activeShift, effectiveCountedCash]);

  const handleCloseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift) return;
    setSubmitting(true);
    try {
      await onCloseShift(activeShift.id, effectiveCountedCash, closeNotes.trim());
      setJustClosedReport({
        ...activeShift,
        status: 'closed',
        countedCash: effectiveCountedCash,
        closeNotes: closeNotes.trim(),
        closedAt: new Date().toISOString(),
      });
      setCounts({});
      setManualCountInput('');
      setCloseNotes('');
    } finally {
      setSubmitting(false);
    }
  };

  const closedHistory = shifts.filter((s) => s.status === 'closed');

  return (
    <div className="flex-1 bg-[#F8FAF9] overflow-y-auto p-6 pb-24 md:pb-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-bold text-[#111827]">
              Shift Close &amp; End-of-Day Summary
            </h1>
            <p className="text-xs text-[#6B7280]">
              Reconcile drawer cash against expected totals and review tender breakdowns.
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl border border-[#DDE5E2] bg-white hover:bg-[#F3F6F5] text-xs font-semibold text-[#111827] inline-flex items-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Print Summary
          </button>
        </header>

        {justClosedReport && !activeShift && (
          <div className="bg-white rounded-2xl border border-[#138B67]/30 p-6 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E8F5F0] text-[#138B67] flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-[#111827]">
                    Shift Closedout Report — {justClosedReport.registerId}
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    Closed by {justClosedReport.cashierName} ·{' '}
                    {new Date(justClosedReport.closedAt || Date.now()).toLocaleString()}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onRequestOpenNewShift}
                className="px-4 py-2.5 rounded-xl bg-[#138B67] hover:bg-[#0F7355] text-white text-xs font-semibold cursor-pointer"
              >
                Open New Shift
              </button>
            </div>
          </div>
        )}

        {activeShift && summary ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Totals & Payment Method Breakdown */}
            <div className="lg:col-span-7 space-y-5">
              <div className="bg-white rounded-2xl border border-[#EEF2F0] p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#111827]">
                      {activeShift.registerId} — Live Shift Totals
                    </h2>
                    <p className="text-xs text-[#6B7280]">
                      Cashier: {activeShift.cashierName} · Opened{' '}
                      {new Date(activeShift.openedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#138B67]">Shift Open</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 py-4 border-y border-[#EEF2F0]">
                  <div>
                    <p className="text-xs text-[#6B7280]">Gross Sales</p>
                    <p className="font-display text-lg font-bold text-[#111827] tabular-nums">
                      {formatCurrency(summary.grossSales, sym)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#6B7280]">Net Sales</p>
                    <p className="font-display text-lg font-bold text-[#138B67] tabular-nums">
                      {formatCurrency(summary.netSales, sym)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#6B7280]">Orders / Refunds / Voids</p>
                    <p className="font-display text-lg font-bold text-[#111827] tabular-nums">
                      {summary.orderCount} / {summary.refundCount} / {summary.voidCount}
                    </p>
                  </div>
                </div>

                <div className="pt-4 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">Opening Cash Float</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatCurrency(summary.openingCash, sym)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">Cash Sales</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatCurrency(summary.cashSalesTotal, sym)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">Card / Debit Sales</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatCurrency(summary.cardSalesTotal, sym)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">E-Wallet / QR Sales</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatCurrency(summary.ewalletSalesTotal, sym)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">Refunds &amp; Voids</span>
                    <span className="font-mono font-semibold text-red-600 tabular-nums">
                      -{formatCurrency(summary.refundsTotal, sym)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-[#EEF2F0] font-bold">
                    <span className="text-[#111827]">Expected Drawer Cash</span>
                    <span className="font-mono text-[#138B67] tabular-nums">
                      {formatCurrency(summary.expectedCash, sym)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Cash Drawer Count & Closeout */}
            <form
              onSubmit={handleCloseSubmit}
              className="lg:col-span-5 bg-white rounded-2xl border border-[#EEF2F0] p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[#138B67]" />
                <h2 className="font-display text-base font-bold text-[#111827]">
                  Count Cash Drawer
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {DENOMINATIONS.map((d) => {
                  const inputId = `denom-${d.label.replace(/[^a-z0-9]/gi, '-').toLowerCase()}`;
                  return (
                    <div key={d.label}>
                      <label
                        htmlFor={inputId}
                        className="block text-[11px] font-medium text-[#6B7280] mb-1"
                      >
                        {d.label}
                      </label>
                      <input
                        id={inputId}
                        type="number"
                        min="0"
                        step={d.isAmount ? '0.01' : '1'}
                        value={counts[d.label] || ''}
                        onChange={(e) => {
                          setCounts((prev) => ({ ...prev, [d.label]: e.target.value }));
                          setManualCountInput('');
                        }}
                        placeholder="0"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#DDE5E2] font-mono text-xs tabular-nums focus:outline-none focus:border-[#138B67]"
                      />
                    </div>
                  );
                })}
              </div>

              <div>
                <label
                  htmlFor="manual-counted-cash"
                  className="block text-xs font-medium text-[#374151] mb-1"
                >
                  Total Counted Cash ({sym})
                </label>
                <input
                  id="manual-counted-cash"
                  type="number"
                  step="0.01"
                  min="0"
                  value={manualCountInput !== '' ? manualCountInput : effectiveCountedCash.toFixed(2)}
                  onChange={(e) => setManualCountInput(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DDE5E2] font-mono text-base font-bold tabular-nums focus:outline-none focus:border-[#138B67]"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-[#EEF2F0] flex items-center justify-between text-xs">
                <span className="font-medium text-[#374151]">Drawer Variance</span>
                <span
                  data-testid="shift-variance"
                  className={`font-mono text-sm font-bold tabular-nums ${
                    Math.abs(summary.variance) < 0.01
                      ? 'text-[#138B67]'
                      : summary.variance > 0
                        ? 'text-amber-700'
                        : 'text-red-600'
                  }`}
                >
                  {summary.variance === 0
                    ? `Balanced (${formatCurrency(0, sym)})`
                    : `${summary.variance > 0 ? 'Over +' : 'Short '}${formatCurrency(
                        summary.variance,
                        sym,
                      )}`}
                </span>
              </div>

              <div>
                <label htmlFor="close-notes-input" className="block text-xs font-medium text-[#374151] mb-1">
                  Closeout Notes
                </label>
                <textarea
                  id="close-notes-input"
                  rows={2}
                  maxLength={280}
                  value={closeNotes}
                  onChange={(e) => setCloseNotes(e.target.value)}
                  placeholder="Optional drawer drop or variance explanation..."
                  className="w-full px-3 py-2 rounded-xl border border-[#DDE5E2] text-xs focus:outline-none focus:border-[#138B67]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-4 rounded-xl bg-[#182220] hover:bg-black text-white font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                {submitting ? 'Closing Shift...' : 'Close Shift & Lock Drawer'}
              </button>
            </form>
          </div>
        ) : (
          !justClosedReport && (
            <div className="bg-white rounded-2xl border border-[#EEF2F0] p-8 text-center">
              <p className="text-sm font-semibold text-[#111827]">No Active Register Shift</p>
              <p className="text-xs text-[#6B7280] mt-1 mb-4">
                Open a register shift with your PIN and starting cash float to ring up orders.
              </p>
              <button
                type="button"
                onClick={onRequestOpenNewShift}
                className="px-4 py-2.5 rounded-xl bg-[#138B67] text-white text-xs font-semibold cursor-pointer"
              >
                Open Shift
              </button>
            </div>
          )
        )}

        {/* Closed Shifts History */}
        <div className="bg-white rounded-2xl border border-[#EEF2F0] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EEF2F0]">
            <h2 className="font-display text-sm font-bold text-[#111827]">
              Previous Shift Closeout Reports
            </h2>
          </div>
          {closedHistory.length === 0 ? (
            <p className="px-6 py-6 text-xs text-[#6B7280]">
              No closed shifts recorded yet. Closed shifts appear here after end-of-day reconciliation.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAF9] text-[#6B7280] border-b border-[#EEF2F0]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Closed At</th>
                    <th className="py-3 px-4 font-semibold">Cashier</th>
                    <th className="py-3 px-4 font-semibold text-right">Orders</th>
                    <th className="py-3 px-4 font-semibold text-right">Gross Sales</th>
                    <th className="py-3 px-4 font-semibold text-right">Expected Cash</th>
                    <th className="py-3 px-4 font-semibold text-right">Counted Cash</th>
                    <th className="py-3 px-4 font-semibold text-right">Variance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F0]">
                  {closedHistory.map((s) => {
                    const gross = s.cashSalesTotal + s.cardSalesTotal + s.ewalletSalesTotal;
                    const variance = roundCents(s.countedCash - s.expectedCash);
                    return (
                      <tr key={s.id} className="hover:bg-[#F8FAF9]">
                        <td className="py-3 px-4 tabular-nums">
                          {new Date(s.closedAt || s.updatedAt).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-medium text-[#111827]">{s.cashierName}</td>
                        <td className="py-3 px-4 text-right tabular-nums">{s.orderCount}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {formatCurrency(gross, sym)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {formatCurrency(s.expectedCash, sym)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {formatCurrency(s.countedCash, sym)}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono font-semibold tabular-nums ${
                            variance === 0 ? 'text-[#138B67]' : 'text-red-600'
                          }`}
                        >
                          {formatCurrency(variance, sym)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
