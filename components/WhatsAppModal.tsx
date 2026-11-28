import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';
import type { CustomerSummary, ReminderLanguage } from '../types/ledger';
import {
  buildWhatsAppReminderMessage,
  buildWhatsAppUrl,
  formatRupees,
} from '../utils/ledger';

interface WhatsAppModalProps {
  customer: CustomerSummary | null;
  shopName: string;
  upiId: string;
  defaultLanguage: ReminderLanguage;
  onClose: () => void;
  onMarkReminded: (customerKey: string, updatedPhone: string) => void;
}

const REMINDER_LANGS: Array<{ id: ReminderLanguage; label: string }> = [
  { id: 'ta', label: 'தமிழ்' },
  { id: 'hi', label: 'हिन्दी' },
  { id: 'te', label: 'తెలుగు' },
  { id: 'kn', label: 'ಕನ್ನಡ' },
  { id: 'en', label: 'English' },
];

export function WhatsAppModal({
  customer,
  shopName,
  upiId,
  defaultLanguage,
  onClose,
  onMarkReminded,
}: WhatsAppModalProps) {
  const [language, setLanguage] = useState<ReminderLanguage>(defaultLanguage);
  const [phone, setPhone] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (customer) {
      setPhone(customer.phone || '');
      setLanguage(defaultLanguage);
      setCopied(false);
    }
  }, [customer, defaultLanguage]);

  useEffect(() => {
    if (!customer) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [customer, onClose]);

  if (!customer) return null;

  const message = buildWhatsAppReminderMessage({
    customerName: customer.name,
    balanceOwed: customer.balanceOwed,
    shopName,
    upiId,
    language,
  });

  const waUrl = buildWhatsAppUrl(phone, message);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      onMarkReminded(customer.normalizedKey, phone.trim());
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="whatsapp-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="whatsapp-modal-title" className="font-display text-lg font-bold text-slate-900">
              WhatsApp Payment Reminder
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {customer.name} · Balance due{' '}
              <span className="font-mono font-semibold text-amber-700 tabular-nums">
                {formatRupees(customer.balanceOwed)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close WhatsApp reminder dialog"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4">
          <div>
            <p className="text-xs font-semibold text-slate-600 mb-2">Reminder Language</p>
            <div
              role="group"
              aria-label="Choose WhatsApp reminder language"
              className="grid grid-cols-5 gap-1 p-1 bg-slate-100 rounded-xl"
            >
              {REMINDER_LANGS.map((lang) => {
                const active = language === lang.id;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => setLanguage(lang.id)}
                    aria-pressed={active}
                    className={`min-h-[38px] px-2 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {lang.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="reminder-phone"
              className="block text-xs font-semibold text-slate-600 mb-1.5"
            >
              Customer WhatsApp Number
            </label>
            <input
              id="reminder-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98401 23456"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 font-mono tabular-nums"
            />
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-600 mb-1.5">Message Preview</p>
            <div
              data-testid="whatsapp-message-preview"
              className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl text-sm text-slate-900 leading-relaxed"
            >
              {message}
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  <span>Copied &amp; Marked</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" aria-hidden="true" />
                  <span>Copy Message</span>
                </>
              )}
            </button>

            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onMarkReminded(customer.normalizedKey, phone.trim())}
              className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
            >
              <span>Open in WhatsApp</span>
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
