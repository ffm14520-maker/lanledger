import type {
  CustomerSummary,
  DailyMetrics,
  SupportedLanguage,
  VoiceProcessResult,
} from '../types/ledger';

export interface LedgerContextRequest {
  shopName: string;
  customers: Array<{ name: string; balanceOwed: number }>;
  dailySummary: {
    cashSales: number;
    creditGiven: number;
    paymentsReceived: number;
    expenses: number;
    netCashInHand: number;
    totalPendingCredit: number;
  };
}

export function buildLedgerContext(
  shopName: string,
  customers: CustomerSummary[],
  metrics: DailyMetrics,
): LedgerContextRequest {
  return {
    shopName,
    customers: customers.map((c) => ({
      name: c.name,
      balanceOwed: c.balanceOwed,
    })),
    dailySummary: {
      cashSales: metrics.cashSales,
      creditGiven: metrics.creditGiven,
      paymentsReceived: metrics.paymentsReceived,
      expenses: metrics.expenses,
      netCashInHand: metrics.netCashInHand,
      totalPendingCredit: metrics.totalPendingCredit,
    },
  };
}

export async function processVoiceText(params: {
  transcript: string;
  preferredLanguage: SupportedLanguage;
  ledgerContext: LedgerContextRequest;
}): Promise<VoiceProcessResult> {
  const res = await fetch('/api/voice/process-text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Voice processing failed (${res.status}).`);
  }
  return data as VoiceProcessResult;
}

export async function transcribeAndProcessAudio(params: {
  audioBase64: string;
  mimeType: string;
  preferredLanguage: SupportedLanguage;
  ledgerContext: LedgerContextRequest;
  browserTranscript?: string;
}): Promise<VoiceProcessResult> {
  const res = await fetch('/api/voice/transcribe-and-process', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Audio transcription failed (${res.status}).`);
  }
  return data as VoiceProcessResult;
}

const clientVocalCache = new Map<string, string>();

export async function synthesizeSpeech(
  text: string,
  voiceGender: 'female' | 'male' = 'female',
  language: SupportedLanguage = 'auto',
): Promise<string> {
  const cacheKey = `${language}|${voiceGender}|${text.trim()}`;
  const cached = clientVocalCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const res = await fetch('/api/voice/speak', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voiceGender, language }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.audioBase64) {
    throw new Error(data.error || 'Pure human vocal playback is momentarily unavailable.');
  }
  const dataUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
  if (clientVocalCache.size >= 30) {
    const oldest = clientVocalCache.keys().next().value;
    if (oldest) clientVocalCache.delete(oldest);
  }
  clientVocalCache.set(cacheKey, dataUrl);
  return dataUrl;
}
