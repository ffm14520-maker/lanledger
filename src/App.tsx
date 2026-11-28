import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FixedMicDock, type FixedMicDockHandle } from './components/FixedMicDock';
import { KpiStrip } from './components/KpiStrip';
import { LedgerTable } from './components/LedgerTable';
import { ManualEntryModal } from './components/ManualEntryModal';
import { PureHumanVocalModal } from './components/PureHumanVocalModal';
import { TopBar } from './components/TopBar';
import { VoiceConfirmationCard } from './components/VoiceConfirmationCard';
import {
  VoiceFeedbackBanner,
  type RetryBannerState,
  type SpokenAnswerState,
} from './components/VoiceFeedbackBanner';
import { WhatsAppModal } from './components/WhatsAppModal';
import {
  DEFAULT_SHOP_NAME,
  DEFAULT_UPI_ID,
  SEED_PHONE_DIRECTORY,
  createSeedTransactions,
} from './data/seedData';
import {
  buildLedgerContext,
  processVoiceText,
  synthesizeSpeech,
  transcribeAndProcessAudio,
} from './services/voiceApi';
import type {
  CustomerSummary,
  LedgerTransaction,
  ManualEntryDraft,
  PendingVoiceTransaction,
  SupportedLanguage,
  TransactionType,
  VoiceProcessResult,
} from './types/ledger';
import {
  buildSpokenAnswerFallback,
  buildTransactionsCsv,
  computeCustomerSummaries,
  computeDailyMetrics,
  findCustomerByName,
  formatRupees,
  getCsvBackupFilename,
  normalizeName,
} from './utils/ledger';
import {
  buildNightlyAudioSummary,
  buildSavedSpokenConfirmation,
  evaluateVoiceTransaction,
  getLocalizedRetryMessage,
  mapSupportedToReminderLanguage,
} from './utils/voiceGuard';
import {
  countCustomHumanVoices,
  loadCustomHumanVoices,
  saveCustomHumanVoices,
  type CustomHumanVoiceMap,
  type HumanVocalSlot,
} from './utils/customHumanVoices';
import {
  transliterateCommonRetailToTamil,
  type TamilVocalGender,
} from './utils/tamilVocal';

const STORAGE_KEYS = {
  transactions: 'lanledger_v1_transactions',
  phones: 'lanledger_v1_phones',
  reminded: 'lanledger_v1_reminded',
  voiceGender: 'lanledger_v1_voice_gender',
};

function loadInitialTransactions(): LedgerTransaction[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.transactions);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Fall back to deterministic seed transactions
  }
  return createSeedTransactions();
}

function loadRecordMap(key: string, fallback: Record<string, string>): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return fallback;
}

export default function App() {
  const [transactions, setTransactions] = useState<LedgerTransaction[]>(loadInitialTransactions);
  const [phoneDirectory, setPhoneDirectory] = useState<Record<string, string>>(() =>
    loadRecordMap(STORAGE_KEYS.phones, SEED_PHONE_DIRECTORY),
  );
  const [remindedMap, setRemindedMap] = useState<Record<string, string>>(() =>
    loadRecordMap(STORAGE_KEYS.reminded, {}),
  );

  const [selectedLanguage, setSelectedLanguage] = useState<SupportedLanguage>('ta');
  const [voiceGender, setVoiceGender] = useState<TamilVocalGender>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEYS.voiceGender) === 'male' ? 'male' : 'female';
    } catch {
      return 'female';
    }
  });
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [highlightedCustomerKey, setHighlightedCustomerKey] = useState<string | null>(null);

  const [autoSpeak, setAutoSpeak] = useState(true);
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingVoiceTransaction | null>(null);
  const [retryBanner, setRetryBanner] = useState<RetryBannerState | null>(null);
  const [spokenBanner, setSpokenBanner] = useState<SpokenAnswerState | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const [customVoices, setCustomVoices] = useState<CustomHumanVoiceMap>(loadCustomHumanVoices);
  const [isVocalStudioOpen, setIsVocalStudioOpen] = useState(false);
  const [csvDownloaded, setCsvDownloaded] = useState(false);

  const [manualModalState, setManualModalState] = useState<{
    isOpen: boolean;
    title: string;
    initialDraft?: Partial<ManualEntryDraft>;
  }>({ isOpen: false, title: 'Add Ledger Entry' });

  const [whatsAppTargetName, setWhatsAppTargetName] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const micDockRef = useRef<FixedMicDockHandle | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.transactions, JSON.stringify(transactions));
    } catch {
      // Ignore storage quota errors
    }
  }, [transactions]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.phones, JSON.stringify(phoneDirectory));
    } catch {
      // Ignore storage quota errors
    }
  }, [phoneDirectory]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.reminded, JSON.stringify(remindedMap));
    } catch {
      // Ignore storage quota errors
    }
  }, [remindedMap]);

  const customers = useMemo(
    () => computeCustomerSummaries(transactions, phoneDirectory, remindedMap),
    [transactions, phoneDirectory, remindedMap],
  );

  const metrics = useMemo(() => computeDailyMetrics(transactions), [transactions]);

  const whatsAppCustomer = useMemo(() => {
    if (!whatsAppTargetName) return null;
    return findCustomerByName(customers, whatsAppTargetName) ?? null;
  }, [customers, whatsAppTargetName]);

  const hasCustomHumanVoices = useMemo(
    () => countCustomHumanVoices(customVoices) > 0,
    [customVoices],
  );

  const playSpokenAudio = useCallback(
    async (
      text: string,
      options?: {
        overrideGender?: TamilVocalGender;
        overrideLanguage?: SupportedLanguage;
        humanSlot?: HumanVocalSlot;
      },
    ) => {
      const slot = options?.humanSlot;
      const customClipUrl = slot ? customVoices[slot] : undefined;

      if (!customClipUrl && !text.trim()) return;
      setVoiceError(null);
      setIsSpeaking(true);

      const activeGender = options?.overrideGender ?? voiceGender;
      const activeLanguage = options?.overrideLanguage ?? selectedLanguage;

      try {
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current = null;
        }

        // Priority 1: Play user's 100% real recorded/uploaded human Tamil vocal clip directly (zero AI)
        const dataUrl =
          customClipUrl ?? (await synthesizeSpeech(text, activeGender, activeLanguage));

        const audio = new Audio(dataUrl);
        audioRef.current = audio;
        audio.onended = () => setIsSpeaking(false);
        audio.onerror = () => setIsSpeaking(false);
        await audio.play();
      } catch (err) {
        // NEVER fall back to robotic browser window.speechSynthesis AI voice
        setIsSpeaking(false);
        if (err instanceof Error && err.message) {
          setVoiceError(err.message);
        }
      }
    },
    [customVoices, selectedLanguage, voiceGender],
  );

  const handleVoiceResult = useCallback(
    (result: VoiceProcessResult) => {
      // 1. Balance Query -> highlight customer row(s) & speak exact balance
      if (result.intent === 'QUERY_BALANCE' && !result.needsRetry) {
        const scope = result.queryTarget?.scope || 'customer';
        const fallback = buildSpokenAnswerFallback({
          customerName: result.queryTarget?.customerName,
          scope,
          transactions,
        });

        const matched = fallback.matchedCustomer;
        if (matched) {
          setTypeFilter('all');
          setHighlightedCustomerKey(matched.normalizedKey);
        }

        const tamilFallback = matched
          ? `${transliterateCommonRetailToTamil(matched.name)} மொத்தம் ${formatRupees(matched.balanceOwed)} பாக்கி தரணும்ங்க.`
          : 'இந்த வாடிக்கையாளருக்கு பாக்கி கணக்கு எதுவும் இல்லைங்க.';

        const spokenText =
          result.spokenResponse?.trim() ||
          (selectedLanguage === 'ta'
            ? tamilFallback
            : matched
              ? `${matched.name} owes a total of ${Math.round(matched.balanceOwed)} rupees.`
              : fallback.answerText);

        setPendingConfirmation(null);
        setRetryBanner(null);
        setSpokenBanner({
          spokenText,
          transcript: result.transcript,
          detectedLanguage: result.detectedLanguage,
          matchedCustomer: matched,
        });

        if (autoSpeak) {
          void playSpokenAudio(spokenText);
        }
        return;
      }

      // 2. Direct WhatsApp Reminder voice command
      if (result.intent === 'SEND_REMINDER' && result.reminderTarget?.customerName && !result.needsRetry) {
        const matched = findCustomerByName(customers, result.reminderTarget.customerName);
        const spokenText =
          result.spokenResponse?.trim() ||
          (matched
            ? `Opening WhatsApp payment reminder for ${matched.name}.`
            : `No pending account found for ${result.reminderTarget.customerName}.`);

        setPendingConfirmation(null);
        setRetryBanner(null);
        if (matched) {
          setHighlightedCustomerKey(matched.normalizedKey);
          if (matched.balanceOwed > 0) {
            setWhatsAppTargetName(matched.name);
          }
        }
        setSpokenBanner({
          spokenText,
          transcript: result.transcript,
          detectedLanguage: result.detectedLanguage,
          matchedCustomer: matched,
        });

        if (autoSpeak) {
          void playSpokenAudio(spokenText);
        }
        return;
      }

      // 3. Transaction extraction with strict incomplete / low-confidence safety guard
      const evaluation = evaluateVoiceTransaction(result);

      if (evaluation.status === 'retry') {
        // NEVER save an incomplete or noisy entry! Show orange retry banner & speak prompt aloud.
        const localizedRetry = getLocalizedRetryMessage(
          selectedLanguage,
          evaluation.missingFields,
        );
        setPendingConfirmation(null);
        setSpokenBanner(null);
        setRetryBanner({
          message: localizedRetry,
          transcript: evaluation.transcript,
          missingFields: evaluation.missingFields,
        });

        if (autoSpeak) {
          void playSpokenAudio(localizedRetry, { humanSlot: 'retry' });
        }
        return;
      }

      // 4. Valid extracted transaction -> display editable Confirmation Card before saving
      setRetryBanner(null);
      setSpokenBanner(null);
      setPendingConfirmation(evaluation.draft);
    },
    [autoSpeak, customers, playSpokenAudio, selectedLanguage, transactions],
  );

  const handleConfirmVoiceTransaction = useCallback(
    (finalEntry: PendingVoiceTransaction) => {
      const customerKey = normalizeName(finalEntry.customerName);
      const newTx: LedgerTransaction = {
        id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        customerName: finalEntry.customerName,
        phone: phoneDirectory[customerKey] || undefined,
        item: finalEntry.item,
        amount: finalEntry.amount,
        type: finalEntry.type,
        timestamp: new Date().toISOString(),
        languageSpoken: finalEntry.detectedLanguage,
        originalUtterance: finalEntry.originalUtterance,
        source: 'voice',
      };

      const updatedTransactions = [newTx, ...transactions];
      setTransactions(updatedTransactions);
      setPendingConfirmation(null);
      setTypeFilter('all');

      const updatedSummaries = computeCustomerSummaries(
        updatedTransactions,
        phoneDirectory,
        remindedMap,
      );
      const matchedCustomer =
        finalEntry.type !== 'expense'
          ? findCustomerByName(updatedSummaries, finalEntry.customerName)
          : undefined;

      if (matchedCustomer) {
        setHighlightedCustomerKey(matchedCustomer.normalizedKey);
      }

      const spokenText = buildSavedSpokenConfirmation(newTx, selectedLanguage);
      setSpokenBanner({
        spokenText,
        transcript: finalEntry.originalUtterance,
        detectedLanguage: finalEntry.detectedLanguage,
        savedTransaction: newTx,
        matchedCustomer,
      });

      if (autoSpeak) {
        void playSpokenAudio(spokenText, { humanSlot: newTx.type });
      }
    },
    [autoSpeak, phoneDirectory, playSpokenAudio, remindedMap, selectedLanguage, transactions],
  );

  const handleSubmitTextCommand = useCallback(
    async (text: string) => {
      setVoiceError(null);
      setRetryBanner(null);
      setIsProcessingVoice(true);
      try {
        const ledgerContext = buildLedgerContext(DEFAULT_SHOP_NAME, customers, metrics);
        const result = await processVoiceText({
          transcript: text,
          preferredLanguage: selectedLanguage,
          ledgerContext,
        });
        handleVoiceResult(result);
      } catch (err) {
        setVoiceError(
          err instanceof Error ? err.message : 'Unable to process voice command right now.',
        );
      } finally {
        setIsProcessingVoice(false);
      }
    },
    [customers, handleVoiceResult, metrics, selectedLanguage],
  );

  const handleSubmitAudioCommand = useCallback(
    async (audioBase64: string, mimeType: string, browserTranscript?: string) => {
      setVoiceError(null);
      setRetryBanner(null);
      setIsProcessingVoice(true);
      try {
        const ledgerContext = buildLedgerContext(DEFAULT_SHOP_NAME, customers, metrics);
        const result = await transcribeAndProcessAudio({
          audioBase64,
          mimeType,
          preferredLanguage: selectedLanguage,
          ledgerContext,
          browserTranscript,
        });
        handleVoiceResult(result);
      } catch (err) {
        setVoiceError(
          err instanceof Error ? err.message : 'Unable to transcribe audio right now.',
        );
      } finally {
        setIsProcessingVoice(false);
      }
    },
    [customers, handleVoiceResult, metrics, selectedLanguage],
  );

  const handleSpeakDailySummary = () => {
    const summaryText = buildNightlyAudioSummary(metrics, DEFAULT_SHOP_NAME, selectedLanguage);
    setRetryBanner(null);
    setSpokenBanner({
      spokenText: summaryText,
      detectedLanguage: 'Daily Summary',
    });
    void playSpokenAudio(summaryText);
  };

  const handleSaveManualEntry = (entry: {
    customerName: string;
    phone: string;
    item: string;
    amount: number;
    type: TransactionType;
  }) => {
    const key = normalizeName(entry.customerName);
    if (entry.phone) {
      setPhoneDirectory((prev) => ({ ...prev, [key]: entry.phone }));
    }

    const newTx: LedgerTransaction = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      customerName: entry.customerName,
      phone: entry.phone || phoneDirectory[key] || undefined,
      item: entry.item,
      amount: entry.amount,
      type: entry.type,
      timestamp: new Date().toISOString(),
      source: 'manual',
    };

    setTransactions((prev) => [newTx, ...prev]);
    const spokenText = buildSavedSpokenConfirmation(newTx, selectedLanguage);
    setSpokenBanner({
      spokenText,
      savedTransaction: newTx,
    });
  };

  const handleDeleteTransaction = (id: string) => {
    setTransactions((prev) => prev.filter((tx) => tx.id !== id));
    setSpokenBanner((prev) => (prev?.savedTransaction?.id === id ? null : prev));
  };

  const handleOpenManualEntry = () => {
    setManualModalState({
      isOpen: true,
      title: 'Add Ledger Entry',
      initialDraft: { type: 'credit' },
    });
  };

  const handleOpenRecordPayment = (customer: CustomerSummary) => {
    setManualModalState({
      isOpen: true,
      title: `Record Payment — ${customer.name}`,
      initialDraft: {
        customerName: customer.name,
        phone: customer.phone,
        type: 'payment',
        item: 'Credit balance repayment',
        amount: customer.balanceOwed > 0 ? String(customer.balanceOwed) : '',
      },
    });
  };

  const handleOpenWhatsApp = (customerName: string) => {
    setWhatsAppTargetName(customerName);
  };

  const handleMarkReminded = (customerKey: string, updatedPhone: string) => {
    const nowIso = new Date().toISOString();
    setRemindedMap((prev) => ({ ...prev, [customerKey]: nowIso }));
    if (updatedPhone) {
      setPhoneDirectory((prev) => ({ ...prev, [customerKey]: updatedPhone }));
    }
  };

  const handleSelectVoiceGender = (next: TamilVocalGender) => {
    setVoiceGender(next);
    try {
      window.localStorage.setItem(STORAGE_KEYS.voiceGender, next);
    } catch {
      // Ignore storage error
    }
  };

  const handleSaveCustomClip = (slot: HumanVocalSlot, audioDataUrl: string) => {
    setCustomVoices((prev) => {
      const updated = { ...prev, [slot]: audioDataUrl };
      saveCustomHumanVoices(updated);
      return updated;
    });
  };

  const handleRemoveCustomClip = (slot: HumanVocalSlot) => {
    setCustomVoices((prev) => {
      const updated = { ...prev };
      delete updated[slot];
      saveCustomHumanVoices(updated);
      return updated;
    });
  };

  const handleDownloadCsv = useCallback(() => {
    if (transactions.length === 0) return;
    const csv = buildTransactionsCsv(transactions);
    // Include UTF-8 BOM so Excel opens Tamil, Hindi, Telugu, and ₹ text cleanly
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = getCsvBackupFilename();
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);

    setCsvDownloaded(true);
    window.setTimeout(() => setCsvDownloaded(false), 3000);
  }, [transactions]);

  return (
    <div className="min-h-screen bg-slate-100 text-slate-950 pb-28 sm:pb-32">
      <TopBar
        shopName={DEFAULT_SHOP_NAME}
        selectedLanguage={selectedLanguage}
        onChangeLanguage={setSelectedLanguage}
        voiceGender={voiceGender}
        hasCustomHumanVoices={hasCustomHumanVoices}
        onOpenVocalStudio={() => setIsVocalStudioOpen(true)}
        autoSpeak={autoSpeak}
        isSpeaking={isSpeaking}
        onToggleAutoSpeak={() => setAutoSpeak((v) => !v)}
        onSpeakDailySummary={handleSpeakDailySummary}
        onDownloadCsv={handleDownloadCsv}
        canDownloadCsv={transactions.length > 0}
        csvDownloaded={csvDownloaded}
        onOpenManualEntry={handleOpenManualEntry}
      />

      <main className="max-w-5xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 flex flex-col gap-4 sm:gap-5">
        {/* Top Summary Bar: Total Sales, Total Expenses, Pending Credit */}
        <KpiStrip
          metrics={metrics}
          onFilterBySales={() => setTypeFilter((f) => (f === 'sale' ? 'all' : 'sale'))}
          onFilterByExpenses={() => setTypeFilter((f) => (f === 'expense' ? 'all' : 'expense'))}
          onFilterByCredit={() => setTypeFilter((f) => (f === 'credit' ? 'all' : 'credit'))}
        />

        {/* Orange Retry Banner / Voice Error / Spoken Confirmation Banner */}
        <VoiceFeedbackBanner
          retryBanner={retryBanner}
          spokenBanner={spokenBanner}
          errorMessage={voiceError}
          isSpeaking={isSpeaking}
          onRetryMic={() => {
            setRetryBanner(null);
            micDockRef.current?.triggerMic();
          }}
          onDismissRetry={() => setRetryBanner(null)}
          onReplaySpeech={(text) => void playSpokenAudio(text)}
          onUndoTransaction={handleDeleteTransaction}
          onOpenWhatsApp={handleOpenWhatsApp}
          onDismissSpoken={() => setSpokenBanner(null)}
          onDismissError={() => setVoiceError(null)}
        />

        {/* Editable Voice Confirmation Card (tap any field to edit before saving) */}
        {pendingConfirmation && (
          <VoiceConfirmationCard
            draft={pendingConfirmation}
            onConfirmSave={handleConfirmVoiceTransaction}
            onDiscard={() => setPendingConfirmation(null)}
          />
        )}

        {/* Center Searchable Ledger Table with 1-click WhatsApp Reminder & Customer Highlight */}
        <LedgerTable
          transactions={transactions}
          customers={customers}
          typeFilter={typeFilter}
          onChangeTypeFilter={setTypeFilter}
          highlightedCustomerKey={highlightedCustomerKey}
          onClearHighlight={() => setHighlightedCustomerKey(null)}
          onDeleteTransaction={handleDeleteTransaction}
          onOpenWhatsApp={handleOpenWhatsApp}
          onRecordPayment={handleOpenRecordPayment}
          onOpenManualEntry={handleOpenManualEntry}
        />
      </main>

      {/* Fixed Bottom Microphone Button & Command Dock */}
      <FixedMicDock
        ref={micDockRef}
        selectedLanguage={selectedLanguage}
        isProcessing={isProcessingVoice}
        onSubmitTextCommand={handleSubmitTextCommand}
        onSubmitAudioCommand={handleSubmitAudioCommand}
        onMicError={(msg) => setVoiceError(msg)}
        onClearError={() => setVoiceError(null)}
      />

      <ManualEntryModal
        isOpen={manualModalState.isOpen}
        title={manualModalState.title}
        initialDraft={manualModalState.initialDraft}
        onClose={() => setManualModalState((s) => ({ ...s, isOpen: false }))}
        onSave={handleSaveManualEntry}
      />

      <WhatsAppModal
        customer={whatsAppCustomer}
        shopName={DEFAULT_SHOP_NAME}
        upiId={DEFAULT_UPI_ID}
        defaultLanguage={mapSupportedToReminderLanguage(selectedLanguage)}
        onClose={() => setWhatsAppTargetName(null)}
        onMarkReminded={handleMarkReminded}
      />

      <PureHumanVocalModal
        isOpen={isVocalStudioOpen}
        selectedLanguage={selectedLanguage}
        voiceGender={voiceGender}
        customVoices={customVoices}
        isSpeaking={isSpeaking}
        onSelectGender={handleSelectVoiceGender}
        onPreviewVocal={(text, gender) =>
          void playSpokenAudio(text, { overrideGender: gender, overrideLanguage: selectedLanguage })
        }
        onSaveCustomClip={handleSaveCustomClip}
        onRemoveCustomClip={handleRemoveCustomClip}
        onClose={() => setIsVocalStudioOpen(false)}
      />
    </div>
  );
}
