export type TamilVocalGender = 'female' | 'male';
export type VocalLanguage = 'ta' | 'hi' | 'te' | 'en' | 'kn';

export function resolveVocalLanguage(
  preferredLanguage?: string,
  text?: string,
): VocalLanguage {
  if (
    preferredLanguage === 'ta' ||
    preferredLanguage === 'hi' ||
    preferredLanguage === 'te' ||
    preferredLanguage === 'en' ||
    preferredLanguage === 'kn'
  ) {
    return preferredLanguage;
  }

  // Auto-detect script from spoken response text when language is 'auto'
  if (text) {
    if (/[\u0C00-\u0C7F]/.test(text)) return 'te'; // Telugu script
    if (/[\u0900-\u097F]/.test(text)) return 'hi'; // Devanagari (Hindi)
    if (/[\u0B80-\u0BFF]/.test(text)) return 'ta'; // Tamil script
    if (/[\u0C80-\u0CFF]/.test(text)) return 'kn'; // Kannada script
    return 'en';
  }

  return 'ta';
}

const CURRENCY_WORD: Record<VocalLanguage, string> = {
  ta: 'ரூபாய்',
  hi: 'रुपये',
  te: 'రూపాయలు',
  en: 'rupees',
  kn: 'ರೂಪಾಯಿ',
};

const TAMIL_UNITS = [
  'பூஜ்ஜியம்',
  'ஒன்று',
  'இரண்டு',
  'மூன்று',
  'நான்கு',
  'ஐந்து',
  'ஆறு',
  'ஏழு',
  'எட்டு',
  'ஒன்பது',
];

const TAMIL_TEENS = [
  'பத்து',
  'பதினொன்று',
  'பன்னிரண்டு',
  'பதின்மூன்று',
  'பதினான்கு',
  'பதினைந்து',
  'பதினாறு',
  'பதினேழு',
  'பதினெட்டு',
  'பத்தொன்பது',
];

const TAMIL_TENS_EXACT: Record<number, string> = {
  2: 'இருபது',
  3: 'முப்பது',
  4: 'நாற்பது',
  5: 'ஐம்பது',
  6: 'அறுபது',
  7: 'எழுபது',
  8: 'எண்பது',
  9: 'தொண்ணூறு',
};

const TAMIL_TENS_JOIN: Record<number, string> = {
  2: 'இருபத்து',
  3: 'முப்பத்து',
  4: 'நாற்பத்து',
  5: 'ஐம்பத்து',
  6: 'அறுபத்து',
  7: 'எழுபத்து',
  8: 'எண்பத்து',
  9: 'தொண்ணூற்று',
};

const TAMIL_HUNDREDS_EXACT: Record<number, string> = {
  1: 'நூறு',
  2: 'இருநூறு',
  3: 'முன்னூறு',
  4: 'நானூறு',
  5: 'ஐநூறு',
  6: 'அறுநூறு',
  7: 'எழுநூறு',
  8: 'எண்ணூறு',
  9: 'தொள்ளாயிரம்',
};

const TAMIL_HUNDREDS_JOIN: Record<number, string> = {
  1: 'நூற்று',
  2: 'இருநூற்று',
  3: 'முன்னூற்று',
  4: 'நானூற்று',
  5: 'ஐநூற்று',
  6: 'அறுநூற்று',
  7: 'எழுநூற்று',
  8: 'எண்ணூற்று',
  9: 'தொள்ளாயிரத்து',
};

const TAMIL_THOUSAND_PREFIX: Record<number, string> = {
  1: 'ஆயிரம்',
  2: 'இரண்டாயிரம்',
  3: 'மூவாயிரம்',
  4: 'நான்காயிரம்',
  5: 'ஐந்தாயிரம்',
  6: 'ஆறாயிரம்',
  7: 'ஏழாயிரம்',
  8: 'எட்டாயிரம்',
  9: 'ஒன்பதாயிரம்',
};

const TAMIL_THOUSAND_JOIN: Record<number, string> = {
  1: 'ஆயிரத்து',
  2: 'இரண்டாயிரத்து',
  3: 'மூவாயிரத்து',
  4: 'நான்காயிரத்து',
  5: 'ஐந்தாயிரத்து',
  6: 'ஆறாயிரத்து',
  7: 'ஏழாயிரத்து',
  8: 'எட்டாயிரத்து',
  9: 'ஒன்பதாயிரத்து',
};

function convertUnderThousandTamil(n: number): string {
  if (n < 10) return TAMIL_UNITS[n];
  if (n < 20) return TAMIL_TEENS[n - 10];
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const rem = n % 10;
    return rem === 0 ? TAMIL_TENS_EXACT[tens] : `${TAMIL_TENS_JOIN[tens]} ${TAMIL_UNITS[rem]}`;
  }
  const hundreds = Math.floor(n / 100);
  const rem = n % 100;
  return rem === 0
    ? TAMIL_HUNDREDS_EXACT[hundreds]
    : `${TAMIL_HUNDREDS_JOIN[hundreds]} ${convertUnderThousandTamil(rem)}`;
}

/**
 * Converts a non-negative integer into natural spoken Tamil words so pure human
 * Tamil vocals pronounce rupee figures authentically without robotic digit cadence.
 */
export function numberToSpokenTamil(value: number): string {
  if (!Number.isFinite(value)) return 'பூஜ்ஜியம்';
  const n = Math.round(Math.abs(value));
  if (n === 0) return TAMIL_UNITS[0];
  if (n < 1000) return convertUnderThousandTamil(n);

  const parts: string[] = [];
  const lakhs = Math.floor(n / 100000);
  const remAfterLakhs = n % 100000;

  if (lakhs > 0) {
    if (lakhs === 1) {
      parts.push(remAfterLakhs === 0 ? 'ஒரு லட்சம்' : 'ஒரு லட்சத்து');
    } else {
      const lakhWords = convertUnderThousandTamil(lakhs);
      parts.push(remAfterLakhs === 0 ? `${lakhWords} லட்சம்` : `${lakhWords} லட்சத்து`);
    }
  }

  const thousands = Math.floor(remAfterLakhs / 1000);
  const rem = remAfterLakhs % 1000;

  if (thousands > 0) {
    if (thousands <= 9) {
      parts.push(rem === 0 ? TAMIL_THOUSAND_PREFIX[thousands] : TAMIL_THOUSAND_JOIN[thousands]);
    } else {
      const thWords = convertUnderThousandTamil(thousands);
      parts.push(rem === 0 ? `${thWords} ஆயிரம்` : `${thWords} ஆயிரத்து`);
    }
  }

  if (rem > 0) {
    parts.push(convertUnderThousandTamil(rem));
  }

  return parts.join(' ').trim();
}

const TAMIL_PHRASE_MAP: Array<[RegExp, string]> = [
  [/\bSri Murugan Provision Store\b/gi, 'ஸ்ரீ முருகன் மளிகை கடை'],
  [/\bMeenakshi Ammal\b/gi, 'மீனாட்சி அம்மாள்'],
  [/\bLakshmi Tiffin\b/gi, 'லட்சுமி டிபன்'],
  [/\bAavin Milk Agency\b/gi, 'ஆவின் பால் முகவர்'],
  [/\bWalk-in Counter\b/gi, 'கடை வாடிக்கையாளர்'],
  [/\bShop Supplier\b/gi, 'மொத்த வியாபாரி'],
  [/\bRamesh\b/gi, 'ரமேஷ்'],
  [/\bKarthik\b/gi, 'கார்த்திக்'],
  [/\bSuresh\b/gi, 'சுரேஷ்'],
  [/\bMurugan\b/gi, 'முருகன்'],
  [/\bPonni Rice\b/gi, 'பொன்னி அரிசி'],
  [/\bIdli Rice\b/gi, 'இட்லி அரிசி'],
  [/\bSunflower Oil\b/gi, 'சூரியகாந்தி எண்ணெய்'],
  [/\bToor Dal\b/gi, 'துவரம் பருப்பு'],
  [/\bUrad Dal\b/gi, 'உளுத்தம் பருப்பு'],
  [/\bWheat Flour\b/gi, 'கோதுமை மாவு'],
  [/\bMilk Supply\b/gi, 'பால் விநியோகம்'],
  [/\bCredit Repayment\b/gi, 'பாக்கி பணம்'],
  [/\bCounter Goods\b/gi, 'மளிகை பொருட்கள்'],
  [/\bRice\b/gi, 'அரிசி'],
  [/\bOil\b/gi, 'எண்ணெய்'],
  [/\bMilk\b/gi, 'பால்'],
  [/\bSugar\b/gi, 'சர்க்கரை'],
  [/\bDal\b/gi, 'பருப்பு'],
  [/\bTamarind\b/gi, 'புளி'],
  [/\bMasala\b/gi, 'மசாலா'],
  [/\bTea\b/gi, 'தேநீர்'],
  [/\bBiscuits\b/gi, 'பிஸ்கட்'],
  [/\bGroceries\b/gi, 'மளிகை'],
  [/சேவ் பண்ணிட்டேன்/g, 'பதிவு செஞ்சிட்டேன்'],
];

/**
 * Replaces common English kirana terms and loanwords with pure natural Tamil words
 * so Tamil vocal synthesis never switches into a robotic English accent mid-sentence.
 */
export function transliterateCommonRetailToTamil(text: string): string {
  let out = text;
  for (const [pattern, tamil] of TAMIL_PHRASE_MAP) {
    out = out.replace(pattern, tamil);
  }
  return out;
}

/**
 * Cleans and normalizes spoken text so the pure human vocal model pronounces
 * currency amounts and pauses like natural everyday human speech in Tamil,
 * Hindi, Telugu, Kannada, or Indian English with zero robotic symbol glitches.
 */
export function preparePureHumanVocalText(
  rawText: string,
  language: VocalLanguage = 'ta',
): string {
  let text = rawText.trim();
  if (!text) return '';

  const rupeeWord = CURRENCY_WORD[language] || 'rupees';

  // Remove markdown/UI formatting characters that can cause unnatural cadence
  text = text.replace(/[*_`~#]/g, '');
  text = text.replace(/\s*[·•—–|]\s*/g, ', ');

  if (language === 'ta') {
    text = transliterateCommonRetailToTamil(text);

    // Convert ₹1,250 or ₹ 500 into pure spoken Tamil words + ரூபாய்
    text = text.replace(/₹\s*(\d+(?:,\d+)*(?:\.\d+)?)/g, (_match, numStr: string) => {
      const cleanNum = Number(numStr.replace(/,/g, ''));
      return `${numberToSpokenTamil(cleanNum)} ${rupeeWord}`;
    });

    // Convert "Rs. 500" / "INR 500" into pure spoken Tamil words + ரூபாய்
    text = text.replace(
      /\b(?:Rs\.?|INR)\s*(\d+(?:,\d+)*(?:\.\d+)?)/gi,
      (_match, numStr: string) => {
        const cleanNum = Number(numStr.replace(/,/g, ''));
        return `${numberToSpokenTamil(cleanNum)} ${rupeeWord}`;
      },
    );

    // Convert standalone digits like "650 ரூபாய்" into pure spoken Tamil number words
    text = text.replace(/\b(\d{1,3}(?:,\d{2,3})*|\d+)\b/g, (numStr) => {
      const cleanNum = Number(numStr.replace(/,/g, ''));
      if (!Number.isFinite(cleanNum) || cleanNum > 9999999) return numStr.replace(/,/g, '');
      return numberToSpokenTamil(cleanNum);
    });
  } else {
    // Convert ₹1,250 or ₹ 500 into native currency word for fluid human pronunciation
    text = text.replace(/₹\s*(\d+(?:,\d+)*(?:\.\d+)?)/g, (_match, numStr: string) => {
      const cleanNum = numStr.replace(/,/g, '');
      return `${cleanNum} ${rupeeWord}`;
    });

    // Convert "Rs. 500" / "Rs 500" / "INR 500" into native currency word
    text = text.replace(
      /\b(?:Rs\.?|INR)\s*(\d+(?:,\d+)*(?:\.\d+)?)/gi,
      (_match, numStr: string) => {
        const cleanNum = numStr.replace(/,/g, '');
        return `${cleanNum} ${rupeeWord}`;
      },
    );

    // Remove commas inside standalone numbers so spoken pacing stays natural
    text = text.replace(/\b(\d{1,3}(?:,\d{2,3})+)\b/g, (num) => num.replace(/,/g, ''));
  }

  // Collapse extra whitespace
  text = text.replace(/\s+/g, ' ').trim();

  return text.slice(0, 420);
}

/** Backwards-compatible alias for Tamil text preparation */
export function preparePureTamilVocalText(rawText: string): string {
  return preparePureHumanVocalText(rawText, 'ta');
}

/**
 * Returns the expressive Voice Design direction for a pure, natural human vocal
 * in Tamil, Hindi, Telugu, Indian English, or Kannada (zero synthetic/AI cadence).
 */
export function getHumanVocalConfig(
  language: VocalLanguage,
  gender: TamilVocalGender,
): {
  voiceName: string;
  stylePrompt: string;
  profileLabel: string;
} {
  const voiceName = gender === 'male' ? 'Charon' : 'Kore';
  const genderDesc =
    gender === 'male'
      ? 'male voice aged 35 with grounded chest resonance, warm organic baritone, and gentle natural breathing'
      : 'female voice aged 30 with warm organic timbre, clear soft diction, and gentle natural breathing';

  switch (language) {
    case 'hi':
      return {
        voiceName,
        profileLabel: gender === 'male' ? 'Hindi Human Male' : 'Hindi Human Female',
        stylePrompt: `Authentic native Hindi human ${genderDesc}, speaking natural everyday conversational Hindi from India with pure human vocal warmth, close-mic dry studio clarity, relaxed friendly shopkeeper pace, zero robotic or AI assistant tone`,
      };
    case 'te':
      return {
        voiceName,
        profileLabel: gender === 'male' ? 'Telugu Human Male' : 'Telugu Human Female',
        stylePrompt: `Authentic native Telugu human ${genderDesc}, speaking natural everyday conversational Telugu from Andhra Pradesh and Telangana with pure human vocal warmth, authentic Telugu vowel cadence, close-mic dry studio clarity, zero robotic or AI assistant tone`,
      };
    case 'en':
      return {
        voiceName,
        profileLabel: gender === 'male' ? 'English Human Male' : 'English Human Female',
        stylePrompt: `Authentic native Indian English human ${genderDesc}, speaking natural warm everyday conversational Indian English with pure human vocal expression, close-mic dry studio clarity, relaxed friendly pace, zero robotic or AI assistant tone`,
      };
    case 'kn':
      return {
        voiceName,
        profileLabel: gender === 'male' ? 'Kannada Human Male' : 'Kannada Human Female',
        stylePrompt: `Authentic native Kannada human ${genderDesc}, speaking natural everyday conversational Kannada from Karnataka with pure human vocal warmth, close-mic dry studio clarity, zero robotic or AI assistant tone`,
      };
    case 'ta':
    default:
      return {
        voiceName,
        profileLabel: gender === 'male' ? 'Pure Tamil Human Male' : 'Pure Tamil Human Female',
        stylePrompt: `Unprocessed authentic native Tamil Nadu human ${genderDesc}, speaking pure everyday colloquial Tamil from Chennai and Madurai like a warm real person talking face-to-face at a neighborhood shop counter, soft authentic Tamil retroflex consonants, pure dry close-mic vocal room presence, unhurried organic rhythm, absolutely zero synthetic, broadcast, or robotic AI assistant tone`,
      };
  }
}

/** Backwards-compatible helper for Tamil vocal config */
export function getHumanTamilVocalConfig(gender: TamilVocalGender) {
  return getHumanVocalConfig('ta', gender);
}

export function getVoicePreviewGreeting(
  language: VocalLanguage,
  gender: TamilVocalGender,
): string {
  switch (language) {
    case 'hi':
      return gender === 'male'
        ? 'नमस्ते, हिंदी पुरुष की प्राकृतिक आवाज़ चुनी गई है।'
        : 'नमस्ते, हिंदी महिला की प्राकृतिक आवाज़ चुनी गई है।';
    case 'te':
      return gender === 'male'
        ? 'నమస్కారం, తెలుగు పురుష సహజ స్వరం ఎంచుకోబడింది.'
        : 'నమస్కారం, తెలుగు మహిళ సహజ స్వరం ఎంచుకోబడింది.';
    case 'en':
      return gender === 'male'
        ? 'Hello, natural human male English voice is now active.'
        : 'Hello, natural human female English voice is now active.';
    case 'kn':
      return gender === 'male'
        ? 'ನಮಸ್ಕಾರ, ಕನ್ನಡ ಪುರುಷ ಸಹಜ ಧ್ವನಿ ಆಯ್ಕೆಯಾಗಿದೆ.'
        : 'ನಮಸ್ಕಾರ, ಕನ್ನಡ ಮಹಿಳಾ ಸಹಜ ಧ್ವನಿ ಆಯ್ಕೆಯಾಗಿದೆ.';
    case 'ta':
    default:
      return gender === 'male'
        ? 'வணக்கம், இயற்கையான தமிழ் ஆண் குரல் தயாராக உள்ளது.'
        : 'வணக்கம், இயற்கையான தமிழ் பெண் குரல் தயாராக உள்ளது.';
  }
}

export function getVocalShortBadge(
  language: VocalLanguage,
  gender: TamilVocalGender,
  hasCustomHumanClips = false,
): string {
  if (hasCustomHumanClips && language === 'ta') {
    return 'தமிழ் · Real';
  }
  const g = gender === 'male' ? 'M' : 'F';
  switch (language) {
    case 'hi':
      return `हिन्दी · ${g}`;
    case 'te':
      return `తెలుగు · ${g}`;
    case 'en':
      return `EN · ${g}`;
    case 'kn':
      return `ಕನ್ನಡ · ${g}`;
    case 'ta':
    default:
      return `தமிழ் · ${g}`;
  }
}
