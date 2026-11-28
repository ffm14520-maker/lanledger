import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type {
  ManualEntryDraft,
  TransactionType,
  ValidationErrors,
} from '../types/ledger';
import { validateManualEntry } from '../utils/ledger';

interface ManualEntryModalProps {
  isOpen: boolean;
  initialDraft?: Partial<ManualEntryDraft>;
  title?: string;
  onClose: () => void;
  onSave: (draft: {
    customerName: string;
    phone: string;
    item: string;
    amount: number;
    type: TransactionType;
  }) => void;
}

const ENTRY_TYPES: Array<{ value: TransactionType; label: string }> = [
  { value: 'credit', label: 'Credit Given' },
  { value: 'sale', label: 'Cash Sale' },
  { value: 'payment', label: 'Payment Received' },
  { value: 'expense', label: 'Expense' },
];

export function ManualEntryModal({
  isOpen,
  initialDraft,
  title = 'Add Ledger Entry',
  onClose,
  onSave,
}: ManualEntryModalProps) {
  const [draft, setDraft] = useState<ManualEntryDraft>({
    customerName: '',
    phone: '',
    item: '',
    amount: '',
    type: 'credit',
  });
  const [errors, setErrors] = useState<ValidationErrors>({});

  useEffect(() => {
    if (isOpen) {
      setDraft({
        customerName: initialDraft?.customerName ?? '',
        phone: initialDraft?.phone ?? '',
        item: initialDraft?.item ?? '',
        amount: initialDraft?.amount ?? '',
        type: initialDraft?.type ?? 'credit',
      });
      setErrors({});
    }
  }, [isOpen, initialDraft]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateManualEntry(draft);
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      return;
    }

    const fallbackParty =
      draft.type === 'expense' ? 'Shop Supplier' : 'Walk-in Counter';

    onSave({
      customerName: draft.customerName.trim() || fallbackParty,
      phone: draft.phone.trim(),
      item: draft.item.trim(),
      amount: Math.round(Number(draft.amount) * 100) / 100,
      type: draft.type,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-entry-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 id="manual-entry-title" className="font-display text-lg font-bold text-slate-900">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close entry dialog"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-5 flex flex-col gap-4">
          <div>
            <p className="text-xs font-semibold text-slate-600 mb-2">Transaction Type</p>
            <div
              role="group"
              aria-label="Select transaction type"
              className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl"
            >
              {ENTRY_TYPES.map((opt) => {
                const active = draft.type === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setDraft((d) => ({ ...d, type: opt.value }));
                      setErrors((prev) => ({ ...prev, customerName: undefined }));
                    }}
                    aria-pressed={active}
                    className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="entry-customer"
              className="block text-xs font-semibold text-slate-600 mb-1.5"
            >
              {draft.type === 'expense' ? 'Supplier / Vendor Name' : 'Customer Name'}
              {(draft.type === 'credit' || draft.type === 'payment') && (
                <span className="text-red-600"> *</span>
              )}
            </label>
            <input
              id="entry-customer"
              type="text"
              value={draft.customerName}
              onChange={(e) => {
                setDraft((d) => ({ ...d, customerName: e.target.value }));
                setErrors((prev) => ({ ...prev, customerName: undefined }));
              }}
              placeholder={
                draft.type === 'expense' ? 'e.g., Aavin Milk Agency' : 'e.g., Ramesh'
              }
              aria-invalid={Boolean(errors.customerName)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {errors.customerName && (
              <p role="alert" className="mt-1 text-xs font-medium text-red-700">
                {errors.customerName}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="entry-amount"
                className="block text-xs font-semibold text-slate-600 mb-1.5"
              >
                Amount (₹) <span className="text-red-600">*</span>
              </label>
              <input
                id="entry-amount"
                type="number"
                inputMode="decimal"
                min="1"
                step="any"
                value={draft.amount}
                onChange={(e) => {
                  setDraft((d) => ({ ...d, amount: e.target.value }));
                  setErrors((prev) => ({ ...prev, amount: undefined }));
                }}
                placeholder="500"
                aria-invalid={Boolean(errors.amount)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 tabular-nums"
              />
              {errors.amount && (
                <p role="alert" className="mt-1 text-xs font-medium text-red-700">
                  {errors.amount}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="entry-phone"
                className="block text-xs font-semibold text-slate-600 mb-1.5"
              >
                Phone (Optional)
              </label>
              <input
                id="entry-phone"
                type="tel"
                value={draft.phone}
                onChange={(e) => setDraft((d) => ({ ...d, phone: e.target.value }))}
                placeholder="+91 98401 23456"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 tabular-nums"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="entry-item"
              className="block text-xs font-semibold text-slate-600 mb-1.5"
            >
              Item / Description <span className="text-red-600">*</span>
            </label>
            <input
              id="entry-item"
              type="text"
              value={draft.item}
              onChange={(e) => {
                setDraft((d) => ({ ...d, item: e.target.value }));
                setErrors((prev) => ({ ...prev, item: undefined }));
              }}
              placeholder="e.g., Ponni Rice 5kg, Milk supply, Balance payment"
              aria-invalid={Boolean(errors.item)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {errors.item && (
              <p role="alert" className="mt-1 text-xs font-medium text-red-700">
                {errors.item}
              </p>
            )}
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              Save Entry
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
