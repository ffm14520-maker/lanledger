import type { LedgerTransaction, SupportedLanguage } from '../types/ledger';

export const DEFAULT_SHOP_NAME = 'Sri Murugan Provision Store';
export const DEFAULT_UPI_ID = 'srimuruganstore@upi';

export const SEED_PHONE_DIRECTORY: Record<string, string> = {
  ramesh: '+91 98401 23456',
  karthik: '+91 98402 67890',
  'meenakshi ammal': '+91 94441 11223',
  suresh: '+91 97890 55443',
  'lakshmi tiffin': '+91 99405 88112',
};

export function createSeedTransactions(): LedgerTransaction[] {
  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString();
  const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString();
  const daysAgo = (d: number, hourOffset = 0) =>
    new Date(now - (d * 24 + hourOffset) * 3_600_000).toISOString();

  return [
    {
      id: 'seed-1',
      customerName: 'Ramesh',
      phone: '+91 98401 23456',
      item: 'Ponni Rice 25kg Bag',
      amount: 950,
      type: 'credit',
      timestamp: minsAgo(25),
      languageSpoken: 'Tanglish',
      originalUtterance: 'Ramesh 950 rooba Ponni rice kadan vaanginaan',
      source: 'voice',
    },
    {
      id: 'seed-2',
      customerName: 'Aavin Milk Agency',
      item: 'Morning Milk Supply',
      amount: 1200,
      type: 'expense',
      timestamp: hoursAgo(2),
      languageSpoken: 'English',
      originalUtterance: 'Paid 1,200 rupees for milk supply',
      source: 'voice',
    },
    {
      id: 'seed-3',
      customerName: 'Walk-in Counter',
      item: 'Morning Groceries, Tea & Biscuits',
      amount: 1840,
      type: 'sale',
      timestamp: hoursAgo(3),
      languageSpoken: 'Tamil',
      originalUtterance: 'Morning counter cash sale 1840 rupees',
      source: 'voice',
    },
    {
      id: 'seed-4',
      customerName: 'Karthik',
      phone: '+91 98402 67890',
      item: 'Sunflower Oil 2L & Masala',
      amount: 520,
      type: 'credit',
      timestamp: hoursAgo(4),
      languageSpoken: 'Tanglish',
      originalUtterance: 'Karthik 520 rooba oil masala kadan',
      source: 'voice',
    },
    {
      id: 'seed-5',
      customerName: 'Ramesh',
      phone: '+91 98401 23456',
      item: 'Partial Cash Repayment',
      amount: 300,
      type: 'payment',
      timestamp: daysAgo(1, 2),
      languageSpoken: 'English',
      originalUtterance: 'Ramesh paid 300 rupees towards his balance',
      source: 'voice',
    },
    {
      id: 'seed-6',
      customerName: 'Meenakshi Ammal',
      phone: '+91 94441 11223',
      item: 'Toor Dal 2kg & Tamarind',
      amount: 410,
      type: 'credit',
      timestamp: daysAgo(1, 5),
      languageSpoken: 'Tamil',
      originalUtterance: 'Meenakshi Ammal 410 rooba paruppu kadan',
      source: 'voice',
    },
    {
      id: 'seed-7',
      customerName: 'Lakshmi Tiffin',
      phone: '+91 99405 88112',
      item: 'Idli Rice & Urad Dal Sack',
      amount: 820,
      type: 'credit',
      timestamp: daysAgo(2, 1),
      languageSpoken: 'Hinglish',
      originalUtterance: 'Lakshmi Tiffin 820 rupay udhaar dal aur chawal',
      source: 'voice',
    },
    {
      id: 'seed-8',
      customerName: 'Suresh',
      phone: '+91 97890 55443',
      item: 'Aashirvaad Wheat Flour 5kg',
      amount: 260,
      type: 'sale',
      timestamp: daysAgo(2, 3),
      languageSpoken: 'Kannada',
      originalUtterance: 'Suresh 260 rupayi atta cash kottru',
      source: 'voice',
    },
  ];
}

export interface VoicePromptSample {
  id: string;
  languageLabel: string;
  langCode: SupportedLanguage;
  intentTag: string;
  utterance: string;
  translation: string;
}

export const VOICE_PROMPT_SAMPLES: VoicePromptSample[] = [
  {
    id: 'sample-ta-pure-credit',
    languageLabel: 'தமிழ் (Pure Tamil)',
    langCode: 'ta',
    intentTag: 'கடன் பதிவு',
    utterance: 'ரமேஷ் அண்ணனுக்கு ஐநூறு ரூபாய் பொன்னி அரிசி கடன் கணக்குல போடுங்க',
    translation: 'Logs ₹500 Ponni Rice credit under Ramesh',
  },
  {
    id: 'sample-ta-pure-query',
    languageLabel: 'தமிழ் (Pure Tamil)',
    langCode: 'ta',
    intentTag: 'பாக்கி விவரம்',
    utterance: 'ரமேஷ் மொத்தம் எவ்வளவு பாக்கி தரணும்?',
    translation: 'Highlights Ramesh rows & speaks total due in Tamil',
  },
  {
    id: 'sample-ta-pure-expense',
    languageLabel: 'தமிழ் (Pure Tamil)',
    langCode: 'ta',
    intentTag: 'கடை செலவு',
    utterance: 'பால் வண்டிக்கு ஆயிரத்து இருநூறு ரூபாய் செலவு கொடுத்தேன்',
    translation: 'Logs ₹1,200 milk supply expense',
  },
  {
    id: 'sample-ta-credit',
    languageLabel: 'Tanglish',
    langCode: 'ta',
    intentTag: 'Log Credit',
    utterance: 'Karthik 350 rooba sunflower oil kadan kanakkula podu',
    translation: 'Logs ₹350 oil credit in Tamil + English',
  },
  {
    id: 'sample-en-credit',
    languageLabel: 'English',
    langCode: 'en',
    intentTag: 'Log Credit',
    utterance: 'Ramesh bought 500 rupees of rice on credit',
    translation: 'Logs ₹500 rice credit under Ramesh',
  },
  {
    id: 'sample-hi-credit',
    languageLabel: 'Hinglish',
    langCode: 'hi',
    intentTag: 'Log Credit',
    utterance: 'Lakshmi Tiffin 450 rupay dal udhaar khata mein likh do',
    translation: 'Logs ₹450 dal credit in Hindi + English',
  },
  {
    id: 'sample-te-credit',
    languageLabel: 'Telugu / Tenglish',
    langCode: 'te',
    intentTag: 'Log Credit',
    utterance: 'Ramesh 500 roopayalu biyyam appu khata lo raayi',
    translation: 'Logs ₹500 rice credit in Telugu + English',
  },
  {
    id: 'sample-retry-missing',
    languageLabel: 'Noise / Missing ₹',
    langCode: 'auto',
    intentTag: 'Test Retry Guard',
    utterance: 'ரமேஷ் அரிசி கடன் வாங்குனாரு',
    translation: 'Missing amount — triggers orange retry banner & Tamil voice prompt',
  },
];

export const LANGUAGE_OPTIONS: Array<{ value: SupportedLanguage; label: string; native: string }> = [
  { value: 'ta', label: 'தமிழ்', native: 'Tamil' },
  { value: 'hi', label: 'हिन्दी', native: 'Hindi' },
  { value: 'te', label: 'తెలుగు', native: 'Telugu' },
  { value: 'en', label: 'English', native: 'English' },
  { value: 'auto', label: 'Auto', native: 'All Indian' },
];
