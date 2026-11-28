export type HumanVocalSlot = 'credit' | 'sale' | 'expense' | 'payment' | 'retry';

export type CustomHumanVoiceMap = Partial<Record<HumanVocalSlot, string>>;

export interface HumanVocalSlotMeta {
  slot: HumanVocalSlot;
  title: string;
  tamilTitle: string;
  suggestedScript: string;
}

export const HUMAN_VOCAL_SLOTS: HumanVocalSlotMeta[] = [
  {
    slot: 'credit',
    title: 'Credit Saved',
    tamilTitle: 'கடன் பதிவு',
    suggestedScript: 'கடன் கணக்குல பதிவு செஞ்சிட்டேன்.',
  },
  {
    slot: 'sale',
    title: 'Cash Sale Saved',
    tamilTitle: 'ரொக்க விற்பனை',
    suggestedScript: 'ரொக்க விற்பனை கணக்குல சேர்த்துட்டேன்.',
  },
  {
    slot: 'expense',
    title: 'Expense Saved',
    tamilTitle: 'கடை செலவு',
    suggestedScript: 'கடை செலவு கணக்குல பதிவு செஞ்சிட்டேன்.',
  },
  {
    slot: 'payment',
    title: 'Payment Received',
    tamilTitle: 'பாக்கி வசூல்',
    suggestedScript: 'பாக்கி பணம் கணக்குல வரவு வச்சிட்டேன்.',
  },
  {
    slot: 'retry',
    title: 'Retry Prompt',
    tamilTitle: 'மறுபடியும் சொல்லுங்க',
    suggestedScript: 'தொகை தெளிவா கேட்கல, மறுபடியும் சொல்லுங்க.',
  },
];

const STORAGE_KEY = 'lanledger_v1_custom_human_vocals';

export function loadCustomHumanVoices(): CustomHumanVoiceMap {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as CustomHumanVoiceMap;
    }
  } catch {
    // Ignore invalid storage data
  }
  return {};
}

export function saveCustomHumanVoices(map: CustomHumanVoiceMap): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

export function countCustomHumanVoices(map: CustomHumanVoiceMap): number {
  return Object.values(map).filter((val) => typeof val === 'string' && val.startsWith('data:audio/')).length;
}
