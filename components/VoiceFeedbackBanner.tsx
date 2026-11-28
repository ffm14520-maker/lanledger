import { AlertTriangle, MessageCircle, Mic, RotateCcw, Volume2, X } from 'lucide-react';
import type { CustomerSummary, LedgerTransaction } from '../types/ledger';
import { formatRupees } from '../utils/ledger';

export interface RetryBannerState {
  message: string;
  transcript: string;
  missingFields: string[];
}

export interface SpokenAnswerState {
  spokenText: string;
  transcript?: string;
  detectedLanguage?: string;
  savedTransaction?: LedgerTransaction;
  matchedCustomer?: CustomerSummary;
}

interface VoiceFeedbackBannerProps {
  retryBanner: RetryBannerState | null;
  spokenBanner: SpokenAnswerState | null;
  errorMessage: string | null;
  isSpeaking: boolean;
  onRetryMic: () => void;
  onDismissRetry: () => void;
  onReplaySpeech: (text: string) => void;
  onUndoTransaction: (txId: string) => void;
  onOpenWhatsApp: (customerName: string) => void;
  onDismissSpoken: () => void;
  onDismissError: () => void;
}

export function VoiceFeedbackBanner({
  retryBanner,
  spokenBanner,
  errorMessage,
  isSpeaking,
  onRetryMic,
  onDismissRetry,
  onReplaySpeech,
  onUndoTransaction,
  onOpenWhatsApp,
  onDismissSpoken,
  onDismissError,
}: VoiceFeedbackBannerProps) {
  return (
    <div className="flex flex-col gap-3">
      {/* High-contrast ORANGE retry banner for noise, low-confidence, or missing amount/type */}
      {retryBanner && (
        <div
          data-testid="orange-retry-banner"
          role="alert"
          className="bg-orange-50 border-2 border-orange-500 rounded-2xl p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-bold text-orange-950 leading-snug">
                {retryBanner.message}
              </p>
              <p className="text-xs text-orange-900/80 mt-0.5">
                Entry was <span className="font-semibold">not saved</span>
                {retryBanner.transcript ? ` · Heard: “${retryBanner.transcript}”` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <button
              type="button"
              onClick={onRetryMic}
              className="min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-bold text-white bg-orange-600 hover:bg-orange-700 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 focus-visible:ring-offset-2"
            >
              <Mic className="w-4 h-4" aria-hidden="true" />
              <span>Repeat Command</span>
            </button>
            <button
              type="button"
              onClick={onDismissRetry}
              aria-label="Dismiss retry warning"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-orange-800 hover:bg-orange-100 rounded-xl transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* System / mic error banner */}
      {errorMessage && (
        <div
          role="alert"
          className="bg-red-50 border border-red-300 rounded-2xl px-4 py-3 text-sm text-red-900 flex items-center justify-between gap-3"
        >
          <p className="font-medium leading-snug">{errorMessage}</p>
          <button
            type="button"
            onClick={onDismissError}
            className="text-xs font-bold text-red-800 hover:underline whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Spoken confirmation or balance query answer banner */}
      {spokenBanner && (
        <div
          data-testid="voice-answer-banner"
          aria-live="polite"
          className="bg-white border border-slate-300 rounded-2xl p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
        >
          <div className="min-w-0">
            {spokenBanner.transcript && (
              <p className="text-xs text-slate-500 truncate">
                Heard: &ldquo;{spokenBanner.transcript}&rdquo;
                {spokenBanner.detectedLanguage ? ` · ${spokenBanner.detectedLanguage}` : ''}
              </p>
            )}
            <p className="text-base font-bold text-slate-900 leading-snug mt-0.5">
              {spokenBanner.spokenText}
            </p>
            {spokenBanner.matchedCustomer && spokenBanner.matchedCustomer.balanceOwed > 0 && (
              <p className="text-xs text-slate-600 mt-1">
                Pending balance for{' '}
                <span className="font-semibold text-slate-900">
                  {spokenBanner.matchedCustomer.name}
                </span>
                :{' '}
                <span className="font-mono font-bold text-amber-700 tabular-nums">
                  {formatRupees(spokenBanner.matchedCustomer.balanceOwed)}
                </span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onReplaySpeech(spokenBanner.spokenText)}
              disabled={isSpeaking}
              aria-label="Play spoken response aloud"
              className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isSpeaking ? 'Speaking…' : 'Listen'}</span>
            </button>

            {spokenBanner.matchedCustomer && spokenBanner.matchedCustomer.balanceOwed > 0 && (
              <button
                type="button"
                onClick={() => onOpenWhatsApp(spokenBanner.matchedCustomer!.name)}
                className="min-h-[38px] px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>WhatsApp Reminder</span>
              </button>
            )}

            {spokenBanner.savedTransaction && (
              <button
                type="button"
                onClick={() => onUndoTransaction(spokenBanner.savedTransaction!.id)}
                className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-red-50 hover:text-red-700 rounded-xl inline-flex items-center gap-1 whitespace-nowrap transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Undo</span>
              </button>
            )}

            <button
              type="button"
              onClick={onDismissSpoken}
              aria-label="Close voice answer"
              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
