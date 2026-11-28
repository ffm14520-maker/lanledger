import type { DailyMetrics } from '../types/ledger';
import { formatRupees } from '../utils/ledger';

interface KpiStripProps {
  metrics: DailyMetrics;
  onFilterBySales: () => void;
  onFilterByExpenses: () => void;
  onFilterByCredit: () => void;
}

export function KpiStrip({
  metrics,
  onFilterBySales,
  onFilterByExpenses,
  onFilterByCredit,
}: KpiStripProps) {
  const totalSales = metrics.cashSales + metrics.paymentsReceived;

  return (
    <section
      aria-label="Shop summary totals"
      className="bg-slate-200 border border-slate-300 rounded-2xl overflow-hidden shadow-xs"
    >
      <div className="grid grid-cols-3 gap-px">
        <button
          type="button"
          onClick={onFilterBySales}
          className="bg-white p-3.5 sm:p-5 text-left hover:bg-emerald-50/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-700"
        >
          <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wide text-slate-600">
            Total Sales
          </p>
          <p
            data-testid="kpi-total-sales"
            className="mt-1 font-mono text-lg sm:text-2xl font-bold text-emerald-700 tabular-nums"
          >
            {formatRupees(totalSales)}
          </p>
          <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
            {metrics.todayEntryCount}{' '}
            {metrics.todayEntryCount === 1 ? 'entry today' : 'entries today'}
          </p>
        </button>

        <button
          type="button"
          onClick={onFilterByExpenses}
          className="bg-white p-3.5 sm:p-5 text-left hover:bg-red-50/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-700"
        >
          <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wide text-slate-600">
            Total Expenses
          </p>
          <p
            data-testid="kpi-expenses"
            className="mt-1 font-mono text-lg sm:text-2xl font-bold text-red-700 tabular-nums"
          >
            {formatRupees(metrics.expenses)}
          </p>
          <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 truncate">
            Supplies &amp; payouts
          </p>
        </button>

        <button
          type="button"
          onClick={onFilterByCredit}
          className="bg-white p-3.5 sm:p-5 text-left hover:bg-amber-50/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-700"
        >
          <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wide text-slate-600">
            Pending Credit
          </p>
          <p
            data-testid="kpi-pending-credit"
            className="mt-1 font-mono text-lg sm:text-2xl font-bold text-amber-700 tabular-nums"
          >
            {formatRupees(metrics.totalPendingCredit)}
          </p>
          <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 tabular-nums truncate">
            {metrics.customersWithDue}{' '}
            {metrics.customersWithDue === 1 ? 'customer owes' : 'customers owe'}
          </p>
        </button>
      </div>
    </section>
  );
}
