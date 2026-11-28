import type {
  DailyMetrics,
  LedgerTransaction,
  PendingVoiceTransaction,
  ReminderLanguage,
  SupportedLanguage,
  TransactionType,
  VoiceProcessResult,
} from '../types/ledger';
import { formatRupees } from './ledger';
import { transliterateCommonRetailToTamil } from './tamilVocal';

const VALID_TYPES: TransactionType[] = ['credit', 'sale', 'expense', 'payment'];

export const DEFAULT_RETRY_SPOKEN_MESSAGE =
  'I did not catch the amount clearly. Please repeat the customer name and amount.';

export const TAMIL_RETRY_SPOKEN_MESSAGE =
  'தொகை தெளிவா கேட்கல. தயவுசெஞ்சு வாடிக்கையாளர் பெயரும் தொகையும் மறுபடியும் சொல்லுங்க.';

export const HINDI_RETRY_SPOKEN_MESSAGE =
  'रकम साफ़ सुनाई नहीं दी। कृपया ग्राहक का नाम और रकम दोबारा बोलें।';

export const TELUGU_RETRY_SPOKEN_MESSAGE =
  'మొత్తం స్పష్టంగా వినిపించలేదు. దయచేసి కస్టమర్ పేరు మరియు మొత్తం మళ్ళీ చెప్పండి.';

export type VoiceEvaluationOutcome =
  | {
      status: 'retry';
      retryMessage: string;
      spokenTamilRetry: string;
      missingFields: string[];
      transcript: string;
      detectedLanguage: string;
    }
  | {
      status: 'ready';
      draft: PendingVoiceTransaction;
    };

export function getLocalizedRetryMessage(
  preferredLanguage: SupportedLanguage,
  missingFields: string[],
): string {
  const missingAmount = missingFields.includes('amount') || missingFields.length === 0;
  const missingType = missingFields.includes('type');

  if (preferredLanguage === 'hi') {
    if (!missingAmount && missingType) {
      return 'यह उधार, नकद बिक्री या खर्च है, यह साफ़ नहीं सुनाई दिया। कृपया दोबारा बोलें।';
    }
    return HINDI_RETRY_SPOKEN_MESSAGE;
  }

  if (preferredLanguage === 'te') {
    if (!missingAmount && missingType) {
      return 'ఇది అప్పు, నగదు అమ్మకం లేదా ఖర్చో స్పష్టంగా తెలియలేదు. దయచేసి మళ్ళీ చెప్పండి.';
    }
    return TELUGU_RETRY_SPOKEN_MESSAGE;
  }

  if (preferredLanguage === 'ta') {
    if (!missingAmount && missingType) {
      return 'இது கடனா, ரொக்க விற்பனையா, இல்ல செலவா என்று தெளிவா கேட்கல. மறுபடியும் சொல்லுங்க.';
    }
    return TAMIL_RETRY_SPOKEN_MESSAGE;
  }

  if (!missingAmount && missingType) {
    return 'I did not catch whether this is credit, cash sale, or expense. Please repeat the transaction clearly.';
  }
  return DEFAULT_RETRY_SPOKEN_MESSAGE;
}

/**
 * Pure safety guard that prevents incomplete, noisy, or low-confidence voice extractions
 * from ever being saved to the ledger.
 */
export function evaluateVoiceTransaction(result: VoiceProcessResult): VoiceEvaluationOutcome {
  const missingFields = Array.isArray(result.missingFields)
    ? result.missingFields.map((f) => String(f).toLowerCase())
    : [];

  const tx = result.transaction;
  const amount = typeof tx?.amount === 'number' && Number.isFinite(tx.amount) ? tx.amount : 0;
  const hasValidAmount = amount > 0 && amount <= 10_000_000;
  const hasValidType = Boolean(tx?.type && VALID_TYPES.includes(tx.type));
  const customerName = tx?.customerName?.trim() || '';
  const item = tx?.item?.trim() || '';

  const computedMissing = new Set<string>(missingFields);
  if (!hasValidAmount) computedMissing.add('amount');
  if (!hasValidType) computedMissing.add('type');
  if ((tx?.type === 'credit' || tx?.type === 'payment') && !customerName) {
    computedMissing.add('customerName');
  }

  const isLowConfidence = result.confidence === 'low';
  const mustRetry =
    result.needsRetry === true ||
    isLowConfidence ||
    result.intent === 'UNKNOWN' ||
    !tx ||
    !hasValidAmount ||
    !hasValidType ||
    ((tx.type === 'credit' || tx.type === 'payment') && !customerName);

  if (mustRetry) {
    const missingList = Array.from(computedMissing);
    let retryMessage = DEFAULT_RETRY_SPOKEN_MESSAGE;
    let spokenTamilRetry = TAMIL_RETRY_SPOKEN_MESSAGE;

    if (!hasValidAmount) {
      retryMessage = DEFAULT_RETRY_SPOKEN_MESSAGE;
      spokenTamilRetry = TAMIL_RETRY_SPOKEN_MESSAGE;
    } else if (!hasValidType) {
      retryMessage =
        'I did not catch whether this is credit, cash sale, or expense. Please repeat the transaction clearly.';
      spokenTamilRetry =
        'இது கடனா, ரொக்க விற்பனையா, இல்ல செலவா என்று தெளிவா கேட்கல. மறுபடியும் சொல்லுங்க.';
    } else if (missingList.includes('customerName')) {
      retryMessage =
        'I did not catch the customer name clearly. Please repeat the customer name and amount.';
      spokenTamilRetry =
        'வாடிக்கையாளர் பெயர் தெளிவா கேட்கல. தயவுசெஞ்சு பெயரும் தொகையும் மறுபடியும் சொல்லுங்க.';
    } else if (result.spokenResponse?.trim()) {
      retryMessage = result.spokenResponse.trim();
    }

    return {
      status: 'retry',
      retryMessage,
      spokenTamilRetry,
      missingFields: missingList,
      transcript: result.transcript,
      detectedLanguage: result.detectedLanguage || 'Unknown',
    };
  }

  const normalizedType = tx.type as TransactionType;
  const fallbackParty =
    normalizedType === 'expense'
      ? 'Shop Supplier'
      : normalizedType === 'sale'
        ? 'Walk-in Counter'
        : customerName;

  return {
    status: 'ready',
    draft: {
      customerName: customerName || fallbackParty,
      item: item || (normalizedType === 'payment' ? 'Credit Repayment' : 'Counter Goods'),
      amount: Math.round(amount * 100) / 100,
      type: normalizedType,
      detectedLanguage: result.detectedLanguage || 'Tamil',
      originalUtterance: result.transcript,
      spokenResponse: result.spokenResponse,
    },
  };
}

/**
 * Generates natural spoken confirmations in pure native script (Hindi, Telugu,
 * Tamil, or Indian English) for authentic human vocal playback.
 */
export function buildSavedSpokenConfirmation(
  tx: Pick<LedgerTransaction, 'customerName' | 'item' | 'amount' | 'type'>,
  preferredLanguage: SupportedLanguage,
): string {
  const amountNum = Math.round(tx.amount);
  const amountFormatted = formatRupees(tx.amount);

  if (preferredLanguage === 'hi') {
    switch (tx.type) {
      case 'credit':
        return `${tx.customerName} के खाते में ${amountFormatted} ${tx.item} उधार सेव कर दिया है।`;
      case 'sale':
        return `${amountFormatted} नकद बिक्री सेव कर दी है।`;
      case 'expense':
        return `${tx.item} के लिए ${amountFormatted} खर्च सेव कर दिया है।`;
      case 'payment':
        return `${tx.customerName} से मिले ${amountFormatted} बकाया भुगतान सेव कर दिया है।`;
    }
  }

  if (preferredLanguage === 'te') {
    switch (tx.type) {
      case 'credit':
        return `${tx.customerName} ఖాతాలో ${amountFormatted} ${tx.item} అప్పు సేవ్ చేశాను.`;
      case 'sale':
        return `${amountFormatted} నగదు అమ్మకం సేవ్ చేశాను.`;
      case 'expense':
        return `${tx.item} కోసం ${amountFormatted} ఖర్చు సేవ్ చేశాను.`;
      case 'payment':
        return `${tx.customerName} ఇచ్చిన ${amountFormatted} బాకీ చెల్లింపు సేవ్ చేశాను.`;
    }
  }

  if (preferredLanguage === 'en' || preferredLanguage === 'auto') {
    switch (tx.type) {
      case 'credit':
        return `Saved ${amountNum} rupees credit for ${tx.customerName}.`;
      case 'sale':
        return `Saved ${amountNum} rupees cash sale for ${tx.item}.`;
      case 'expense':
        return `Saved ${amountNum} rupees expense for ${tx.item}.`;
      case 'payment':
        return `Saved ${amountNum} rupees payment received from ${tx.customerName}.`;
    }
  }

  // Pure natural spoken Tamil script (zero English words) like a real human Tamil Nadu shop assistant
  const tamilCustomer = transliterateCommonRetailToTamil(tx.customerName);
  const tamilItem = transliterateCommonRetailToTamil(tx.item);
  switch (tx.type) {
    case 'credit':
      return `சரிங்க, ${tamilCustomer} கணக்குல ${amountFormatted} ${tamilItem} கடன் பதிவு செஞ்சிட்டேன்.`;
    case 'sale':
      return `சரிங்க, ${amountFormatted} ரொக்க விற்பனை கணக்குல சேர்த்துட்டேன்.`;
    case 'expense':
      return `சரிங்க, ${tamilItem} செலவு ${amountFormatted} கணக்குல பதிவு செஞ்சிட்டேன்.`;
    case 'payment':
      return `சரிங்க, ${tamilCustomer} கொடுத்த ${amountFormatted} பாக்கி பணம் வரவு வச்சிட்டேன்.`;
  }
}

export function buildNightlyAudioSummary(
  metrics: DailyMetrics,
  shopName: string,
  preferredLanguage: SupportedLanguage,
): string {
  const totalSales = metrics.cashSales + metrics.paymentsReceived;

  if (preferredLanguage === 'hi') {
    return `${shopName} का आज का हिसाब: कुल बिक्री ${formatRupees(totalSales)}, कुल खर्च ${formatRupees(metrics.expenses)}, और ${metrics.customersWithDue} ग्राहकों का कुल उधार ${formatRupees(metrics.totalPendingCredit)} बाकी है।`;
  }
  if (preferredLanguage === 'te') {
    return `${shopName} ఈ రోజు లెక్క: మొత్తం అమ్మకాలు ${formatRupees(totalSales)}, మొత్తం ఖర్చులు ${formatRupees(metrics.expenses)}, మరియు ${metrics.customersWithDue} కస్టమర్ల దగ్గర మొత్తం బాకీ ${formatRupees(metrics.totalPendingCredit)} రావాలి.`;
  }
  if (preferredLanguage === 'en' || preferredLanguage === 'auto') {
    return `Daily summary for ${shopName}: Total sales are ${formatRupees(totalSales)}, total expenses are ${formatRupees(metrics.expenses)}, and pending credit is ${formatRupees(metrics.totalPendingCredit)} across ${metrics.customersWithDue} customers.`;
  }
  if (preferredLanguage === 'kn') {
    return `${shopName} ಇಂದಿನ ಲೆಕ್ಕ: ಒಟ್ಟು ಮಾರಾಟ ${formatRupees(totalSales)}, ಖರ್ಚು ${formatRupees(metrics.expenses)}, ಮತ್ತು ${metrics.customersWithDue} ಗ್ರಾಹಕರಿಂದ ${formatRupees(metrics.totalPendingCredit)} ಬಾಕಿ ಬರಬೇಕು.`;
  }

  // Pure natural spoken Tamil for authentic Tamil human vocal readout
  return `இன்றைய கடை கணக்கு சுருக்கம்: மொத்த விற்பனை ${formatRupees(totalSales)}, மொத்த செலவு ${formatRupees(metrics.expenses)}, ${metrics.customersWithDue} வாடிக்கையாளர்களிடம் மொத்த பாக்கி ${formatRupees(metrics.totalPendingCredit)} வரணும்.`;
}

export function mapSupportedToReminderLanguage(lang: SupportedLanguage): ReminderLanguage {
  if (lang === 'ta' || lang === 'hi' || lang === 'te' || lang === 'kn' || lang === 'en') {
    return lang;
  }
  return 'en';
}
