import { AudioLines, Check, Download, Plus, UserRound, Volume2, VolumeX } from 'lucide-react';
import { LANGUAGE_OPTIONS } from '../data/seedData';
import type { SupportedLanguage } from '../types/ledger';
import {
  getVocalShortBadge,
  resolveVocalLanguage,
  type TamilVocalGender,
} from '../utils/tamilVocal';

interface TopBarProps {
  shopName: string;
  selectedLanguage: SupportedLanguage;
  onChangeLanguage: (lang: SupportedLanguage) => void;
  voiceGender: TamilVocalGender;
  hasCustomHumanVoices: boolean;
  onOpenVocalStudio: () => void;
  autoSpeak: boolean;
  isSpeaking: boolean;
  onToggleAutoSpeak: () => void;
  onSpeakDailySummary: () => void;
  onDownloadCsv: () => void;
  canDownloadCsv: boolean;
  csvDownloaded: boolean;
  onOpenManualEntry: () => void;
}

export function TopBar({
  shopName,
  selectedLanguage,
  onChangeLanguage,
  voiceGender,
  hasCustomHumanVoices,
  onOpenVocalStudio,
  autoSpeak,
  isSpeaking,
  onToggleAutoSpeak,
  onSpeakDailySummary,
  onDownloadCsv,
  canDownloadCsv,
  csvDownloaded,
  onOpenManualEntry,
}: TopBarProps) {
  const activeVocalLang = resolveVocalLanguage(selectedLanguage);
  const vocalBadge = getVocalShortBadge(activeVocalLang, voiceGender, hasCustomHumanVoices);

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-5xl mx-auto px-3.5 sm:px-6 h-14 flex items-center justify-between gap-2">
        <div className="flex flex-col justify-center min-w-0 leading-tight">
          <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-950 whitespace-nowrap">
            LanLedger
          </span>
          <span className="hidden lg:block text-[11px] font-medium text-slate-500 truncate max-w-[160px]">
            {shopName}
          </span>
        </div>

        {/* Desktop language switcher */}
        <div
          role="group"
          aria-label="Preferred spoken and reminder language"
          className="hidden md:flex items-center gap-0.5 p-1 bg-slate-100 rounded-xl border border-slate-200 shrink-0"
        >
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = selectedLanguage === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeLanguage(opt.value)}
                aria-pressed={active}
                className={`px-2 py-1 min-h-[30px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                  active
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenVocalStudio}
            aria-label={`Open pure human vocal studio (currently ${vocalBadge})`}
            title={`Pure Human Vocal (${vocalBadge}) — choose Female/Male or record your real human Tamil voice`}
            className={`min-h-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
              hasCustomHumanVoices && activeVocalLang === 'ta'
                ? 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200'
                : 'text-slate-800 bg-slate-100 hover:bg-slate-200'
            }`}
          >
            <UserRound
              className={`w-3.5 h-3.5 shrink-0 ${
                hasCustomHumanVoices && activeVocalLang === 'ta'
                  ? 'text-emerald-700'
                  : 'text-blue-700'
              }`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">{vocalBadge}</span>
            <span className="sm:hidden">
              {hasCustomHumanVoices && activeVocalLang === 'ta'
                ? 'Real'
                : voiceGender === 'female'
                  ? 'F'
                  : 'M'}
            </span>
          </button>

          <button
            type="button"
            onClick={onSpeakDailySummary}
            disabled={isSpeaking}
            aria-label="Listen to daily spoken summary"
            title="Play daily spoken summary in pure human vocal"
            className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
          >
            <AudioLines className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden lg:inline">Summary</span>
          </button>

          <button
            type="button"
            onClick={onDownloadCsv}
            disabled={!canDownloadCsv}
            aria-label="Download CSV"
            title="Download entire transaction history as CSV backup"
            className={`min-h-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
              csvDownloaded
                ? 'text-emerald-800 bg-emerald-50 border border-emerald-200'
                : 'text-slate-700 bg-slate-100 hover:bg-slate-200'
            }`}
          >
            {csvDownloaded ? (
              <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
            ) : (
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {csvDownloaded ? 'Downloaded' : 'Download CSV'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleAutoSpeak}
            aria-pressed={autoSpeak}
            aria-label={autoSpeak ? 'Mute voice playback' : 'Enable voice playback'}
            title={autoSpeak ? 'Human vocal playback on' : 'Voice playback muted'}
            className="min-h-[38px] min-w-[38px] px-2 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
          >
            {autoSpeak ? (
              <Volume2 className="w-4 h-4 text-slate-800" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-500" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenManualEntry}
            className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 min-h-[38px] text-xs sm:text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-1"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Add</span>
            <span className="hidden lg:inline">Entry</span>
          </button>
        </div>
      </div>

      {/* Compact mobile language selector strip */}
      <div className="md:hidden border-t border-slate-100 px-3 py-1.5 bg-slate-50/80">
        <div
          role="group"
          aria-label="Preferred language"
          className="grid grid-cols-5 gap-1"
        >
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = selectedLanguage === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeLanguage(opt.value)}
                aria-pressed={active}
                className={`py-1 min-h-[32px] text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-slate-950 shadow-xs border border-slate-200'
                    : 'text-slate-600'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}
