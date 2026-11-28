import { useEffect, useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import type { PendingVoiceTransaction, TransactionType } from '../types/ledger';
import { TRANSACTION_LABELS, formatRupees } from '../utils/ledger';

interface VoiceConfirmationCardProps {
  draft: PendingVoiceTransaction;
  onConfirmSave: (finalEntry: PendingVoiceTransaction) => void;
  onDiscard: () => void;
}

type EditableField = 'customerName' | 'item' | 'amount' | null;

const TYPE_OPTIONS: Array<{ value: TransactionType; label: string; activeClass: string }> = [
  { value: 'credit', label: 'Credit', activeClass: 'bg-amber-600 text-white border-amber-600' },
  { value: 'sale', label: 'Cash Sale', activeClass: 'bg-emerald-700 text-white border-emerald-700' },
  { value: 'expense', label: 'Expense', activeClass: 'bg-red-700 text-white border-red-700' },
  { value: 'payment', label: 'Payment', activeClass: 'bg-blue-700 text-white border-blue-700' },
];

export function VoiceConfirmationCard({
  draft,
  onConfirmSave,
  onDiscard,
}: VoiceConfirmationCardProps) {
  const [customerName, setCustomerName] = useState(draft.customerName);
  const [item, setItem] = useState(draft.item);
  const [amountInput, setAmountInput] = useState(String(draft.amount));
  const [type, setType] = useState<TransactionType>(draft.type);
  const [editingField, setEditingField] = useState<EditableField>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setCustomerName(draft.customerName);
    setItem(draft.item);
    setAmountInput(String(draft.amount));
    setType(draft.type);
    setEditingField(null);
    setValidationError(null);
  }, [draft]);

  const parsedAmount = Number(amountInput);

  const handleConfirm = () => {
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setValidationError('Enter a valid amount greater than ₹0 before saving.');
      setEditingField('amount');
      return;
    }
    if ((type === 'credit' || type === 'payment') && !customerName.trim()) {
      setValidationError('Customer name is required for credit or payment entries.');
      setEditingField('customerName');
      return;
    }
    if (!item.trim()) {
      setValidationError('Enter an item or description before saving.');
      setEditingField('item');
      return;
    }

    setValidationError(null);
    onConfirmSave({
      ...draft,
      customerName:
        customerName.trim() || (type === 'expense' ? 'Shop Supplier' : 'Walk-in Counter'),
      item: item.trim(),
      amount: Math.round(parsedAmount * 100) / 100,
      type,
    });
  };

  return (
    <section
      data-testid="voice-confirmation-card"
      aria-label="Confirm extracted voice transaction"
      className="bg-white border-2 border-blue-700 rounded-2xl shadow-md overflow-hidden"
    >
      <div className="px-4 sm:px-5 py-3 bg-blue-50/80 border-b border-blue-200 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-sm sm:text-base font-bold text-slate-900">
              Confirm Voice Entry
            </h2>
            <span className="text-xs font-medium text-blue-800">
              {draft.detectedLanguage}
            </span>
          </div>
          <p className="text-xs text-slate-600 truncate mt-0.5">
            Heard: &ldquo;{draft.originalUtterance}&rdquo;
          </p>
        </div>
        <span className="text-xs font-medium text-slate-600">
          Tap any field below to edit before saving
        </span>
      </div>

      <div className="p-4 sm:p-5 flex flex-col gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Customer Name tile */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Customer / Party
            </p>
            {editingField === 'customerName' ? (
              <div className="mt-1.5 flex items-center gap-1.5">
                <label htmlFor="confirm-customer-input" className="sr-only">
                  Edit Customer Name
                </label>
                <input
                  id="confirm-customer-input"
                  type="text"
                  autoFocus
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setEditingField(null);
                  }}
                  onBlur={() => setEditingField(null)}
                  className="w-full min-h-[38px] px-2.5 py-1 text-sm font-semibold text-slate-900 bg-white border border-blue-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setEditingField('customerName')}
                aria-label={`Edit customer name: ${customerName}`}
                className="mt-1 w-full min-h-[38px] text-left flex items-center justify-between gap-2 group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <span className="text-base font-bold text-slate-900 truncate">
                  {customerName || 'Tap to add'}
                </span>
                <Pencil
                  className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-700 shrink-0"
                  aria-hidden="true"
                />
              </button>
            )}
          </div>

          {/* Item tile */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Item / Details
            </p>
            {editingField === 'item' ? (
              <div className="mt-1.5 flex items-center gap-1.5">
                <label htmlFor="confirm-item-input" className="sr-only">
                  Edit Item Description
                </label>
                <input
                  id="confirm-item-input"
                  type="text"
                  autoFocus
                  value={item}
                  onChange={(e) => setItem(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setEditingField(null);
                  }}
                  onBlur={() => setEditingField(null)}
                  className="w-full min-h-[38px] px-2.5 py-1 text-sm font-semibold text-slate-900 bg-white border border-blue-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setEditingField('item')}
                aria-label={`Edit item: ${item}`}
                className="mt-1 w-full min-h-[38px] text-left flex items-center justify-between gap-2 group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <span className="text-base font-bold text-slate-900 truncate">
                  {item || 'Tap to add'}
                </span>
                <Pencil
                  className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-700 shrink-0"
                  aria-hidden="true"
                />
              </button>
            )}
          </div>

          {/* Amount in Rupees tile */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Amount (Rupees)
            </p>
            {editingField === 'amount' ? (
              <div className="mt-1.5 flex items-center gap-1.5">
                <label htmlFor="confirm-amount-input" className="sr-only">
                  Edit Amount in Rupees
                </label>
                <input
                  id="confirm-amount-input"
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="any"
                  autoFocus
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setEditingField(null);
                  }}
                  onBlur={() => setEditingField(null)}
                  className="w-full min-h-[38px] px-2.5 py-1 font-mono text-base font-bold text-slate-900 bg-white border border-blue-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 tabular-nums"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setEditingField('amount')}
                aria-label={`Edit amount: ${formatRupees(Number.isFinite(parsedAmount) ? parsedAmount : 0)}`}
                className="mt-1 w-full min-h-[38px] text-left flex items-center justify-between gap-2 group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {formatRupees(Number.isFinite(parsedAmount) ? parsedAmount : 0)}
                </span>
                <Pencil
                  className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-700 shrink-0"
                  aria-hidden="true"
                />
              </button>
            )}
          </div>
        </div>

        {/* Transaction Type selector */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Transaction Type ({TRANSACTION_LABELS[type]})
            </span>
            <div
              role="group"
              aria-label="Select transaction type"
              className="flex flex-wrap items-center gap-1.5"
            >
              {TYPE_OPTIONS.map((opt) => {
                const active = type === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setType(opt.value)}
                    aria-pressed={active}
                    className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      active
                        ? opt.activeClass
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 sm:self-end">
            <button
              type="button"
              onClick={onDiscard}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              <span>Discard</span>
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="min-h-[44px] px-5 py-2 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>Confirm &amp; Save</span>
            </button>
          </div>
        </div>

        {validationError && (
          <p role="alert" className="text-xs font-semibold text-red-700">
            {validationError}
          </p>
        )}
      </div>
    </section>
  );
}
