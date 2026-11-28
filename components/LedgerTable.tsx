import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, MessageCircle, Search, Trash2, X } from 'lucide-react';
import type { CustomerSummary, LedgerTransaction, TransactionType } from '../types/ledger';
import {
  TRANSACTION_LABELS,
  filterTransactions,
  formatRelativeTime,
  formatRupees,
  normalizeName,
} from '../utils/ledger';

interface LedgerTableProps {
  transactions: LedgerTransaction[];
  customers: CustomerSummary[];
  typeFilter: 'all' | TransactionType;
  onChangeTypeFilter: (filter: 'all' | TransactionType) => void;
  highlightedCustomerKey: string | null;
  onClearHighlight: () => void;
  onDeleteTransaction: (id: string) => void;
  onOpenWhatsApp: (customerName: string) => void;
  onRecordPayment: (customer: CustomerSummary) => void;
  onOpenManualEntry: () => void;
}

const FILTER_TABS: Array<{ value: 'all' | TransactionType; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'credit', label: 'Credit' },
  { value: 'sale', label: 'Cash Sales' },
  { value: 'expense', label: 'Expenses' },
  { value: 'payment', label: 'Payments' },
];

const TYPE_COLOR_CLASS: Record<TransactionType, string> = {
  credit: 'text-amber-800',
  sale: 'text-emerald-700',
  payment: 'text-blue-700',
  expense: 'text-red-700',
};

const AMOUNT_PREFIX: Record<TransactionType, string> = {
  credit: '',
  sale: '+',
  payment: '+',
  expense: '−',
};

export function LedgerTable({
  transactions,
  customers,
  typeFilter,
  onChangeTypeFilter,
  highlightedCustomerKey,
  onClearHighlight,
  onDeleteTransaction,
  onOpenWhatsApp,
  onRecordPayment,
  onOpenManualEntry,
}: LedgerTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const firstHighlightedRef = useRef<HTMLTableRowElement | null>(null);

  const customerMap = useMemo(() => {
    const map = new Map<string, CustomerSummary>();
    for (const c of customers) {
      map.set(c.normalizedKey, c);
    }
    return map;
  }, [customers]);

  const highlightedCustomer = highlightedCustomerKey
    ? customerMap.get(highlightedCustomerKey) ?? null
    : null;

  const visibleTransactions = useMemo(
    () => filterTransactions(transactions, { typeFilter, searchQuery }),
    [transactions, typeFilter, searchQuery],
  );

  useEffect(() => {
    if (highlightedCustomerKey && firstHighlightedRef.current) {
      firstHighlightedRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [highlightedCustomerKey]);

  let assignedHighlightRef = false;

  return (
    <section
      aria-label="Searchable digital ledger"
      className="bg-white border border-slate-300 rounded-2xl overflow-hidden shadow-xs"
    >
      <div className="p-4 sm:px-6 border-b border-slate-200 flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg sm:text-xl font-bold text-slate-950">
              Shop Ledger
            </h1>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {visibleTransactions.length} of {transactions.length} entries · Stored locally on device
            </p>
          </div>
        </div>

        {/* Search + Filter controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="relative flex-1 sm:max-w-sm">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="ledger-search" className="sr-only">
              Search ledger by customer, item, or amount
            </label>
            <input
              id="ledger-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customer, item, or ₹ amount…"
              className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>

          <div
            role="group"
            aria-label="Filter transactions by type"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto border border-slate-200"
          >
            {FILTER_TABS.map((tab) => {
              const active = typeFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => onChangeTypeFilter(tab.value)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 min-h-[34px] text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                    active
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Highlighted customer bar triggered by voice balance query */}
        {highlightedCustomer && (
          <div
            data-testid="highlighted-customer-bar"
            className="px-3.5 py-2.5 bg-amber-50 border border-amber-300 rounded-xl flex flex-wrap items-center justify-between gap-2.5"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
              <span className="font-bold text-amber-950">
                Highlighted: {highlightedCustomer.name}
              </span>
              <span aria-hidden="true" className="text-amber-400">
                ·
              </span>
              <span className="font-mono font-bold text-amber-800 tabular-nums">
                {highlightedCustomer.balanceOwed > 0
                  ? `${formatRupees(highlightedCustomer.balanceOwed)} pending`
                  : 'Settled (₹0 due)'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {highlightedCustomer.balanceOwed > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => onRecordPayment(highlightedCustomer)}
                    className="min-h-[34px] px-2.5 py-1 text-xs font-semibold text-blue-800 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Settle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenWhatsApp(highlightedCustomer.name)}
                    className="min-h-[34px] px-3 py-1 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onClearHighlight}
                aria-label="Clear customer highlight"
                className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center text-amber-900 hover:bg-amber-100 rounded-lg"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {visibleTransactions.length === 0 ? (
        <div className="p-10 text-center flex flex-col items-center gap-3">
          <p className="text-sm font-semibold text-slate-800">No matching ledger entries</p>
          <p className="text-xs text-slate-500 max-w-sm">
            {transactions.length === 0
              ? 'Tap the microphone below to speak your first sale, credit, or expense.'
              : 'Try clearing your search or switching the transaction filter.'}
          </p>
          {transactions.length === 0 && (
            <button
              type="button"
              onClick={onOpenManualEntry}
              className="mt-1 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
            >
              Add First Entry
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                <th scope="col" className="py-3 pl-4 sm:pl-6 pr-3">
                  Customer / Item
                </th>
                <th scope="col" className="py-3 px-2.5 whitespace-nowrap">
                  Type
                </th>
                <th scope="col" className="py-3 px-2.5 text-right whitespace-nowrap">
                  Amount
                </th>
                <th scope="col" className="py-3 pl-2.5 pr-4 sm:pr-6 text-right whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody data-testid="ledger-rows" className="divide-y divide-slate-200/80">
              {visibleTransactions.map((tx) => {
                const txKey = normalizeName(tx.customerName);
                const isHighlighted =
                  Boolean(highlightedCustomerKey) && txKey === highlightedCustomerKey;
                const customerSummary = customerMap.get(txKey);

                let refProp: React.RefObject<HTMLTableRowElement | null> | undefined;
                if (isHighlighted && !assignedHighlightRef) {
                  assignedHighlightRef = true;
                  refProp = firstHighlightedRef;
                }

                return (
                  <tr
                    key={tx.id}
                    ref={refProp}
                    data-highlighted={isHighlighted ? 'true' : 'false'}
                    className={`transition-colors ${
                      isHighlighted
                        ? 'bg-amber-50/90 shadow-[inset_4px_0_0_0_#d97706]'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-3.5 pl-4 sm:pl-6 pr-3 align-top">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <p className="text-sm font-bold text-slate-950">{tx.customerName}</p>
                        {tx.type === 'credit' &&
                          customerSummary &&
                          customerSummary.balanceOwed > 0 && (
                            <span className="text-[11px] font-mono font-semibold text-amber-800 tabular-nums">
                              (Due {formatRupees(customerSummary.balanceOwed)})
                            </span>
                          )}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-700 mt-0.5">{tx.item}</p>
                      <p className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-1.5">
                        <span>{tx.source === 'voice' ? 'Voice' : 'Manual'}</span>
                        {tx.languageSpoken && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{tx.languageSpoken}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatRelativeTime(tx.timestamp)}</span>
                      </p>
                    </td>
                    <td className="py-3.5 px-2.5 align-top whitespace-nowrap">
                      <span className={`text-xs font-bold ${TYPE_COLOR_CLASS[tx.type]}`}>
                        {TRANSACTION_LABELS[tx.type]}
                      </span>
                    </td>
                    <td className="py-3.5 px-2.5 align-top text-right whitespace-nowrap">
                      <span
                        className={`font-mono text-sm sm:text-base font-bold tabular-nums ${TYPE_COLOR_CLASS[tx.type]}`}
                      >
                        {AMOUNT_PREFIX[tx.type]}
                        {formatRupees(tx.amount)}
                      </span>
                    </td>
                    <td className="py-3.5 pl-2.5 pr-4 sm:pr-6 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {tx.type === 'credit' && (
                          <button
                            type="button"
                            onClick={() => onOpenWhatsApp(tx.customerName)}
                            aria-label={`Send WhatsApp reminder to ${tx.customerName}`}
                            title="Send WhatsApp Payment Reminder"
                            className="min-h-[36px] px-2.5 py-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
                          >
                            <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span className="hidden sm:inline">WhatsApp</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteTransaction(tx.id)}
                          aria-label={`Delete ${tx.item} for ${tx.customerName}`}
                          title="Delete entry"
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
