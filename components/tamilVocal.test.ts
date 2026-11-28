import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getHumanTamilVocalConfig,
  getHumanVocalConfig,
  numberToSpokenTamil,
  preparePureHumanVocalText,
  preparePureTamilVocalText,
  resolveVocalLanguage,
  transliterateCommonRetailToTamil,
} from './tamilVocal';

test('numberToSpokenTamil converts rupee amounts into pure spoken Tamil words', () => {
  assert.equal(numberToSpokenTamil(0), 'பூஜ்ஜியம்');
  assert.equal(numberToSpokenTamil(500), 'ஐநூறு');
  assert.equal(numberToSpokenTamil(650), 'அறுநூற்று ஐம்பது');
  assert.equal(numberToSpokenTamil(1200), 'ஆயிரத்து இருநூறு');
  assert.equal(numberToSpokenTamil(1840), 'ஆயிரத்து எண்ணூற்று நாற்பது');
  assert.equal(numberToSpokenTamil(2400), 'இரண்டாயிரத்து நானூறு');
});

test('transliterateCommonRetailToTamil converts English retail terms and loanwords into pure Tamil', () => {
  assert.equal(
    transliterateCommonRetailToTamil('Ramesh கணக்குல Rice கடன் சேவ் பண்ணிட்டேன்.'),
    'ரமேஷ் கணக்குல அரிசி கடன் பதிவு செஞ்சிட்டேன்.',
  );
});

test('preparePureTamilVocalText converts rupee symbols, numbers, and names into 100% pure Tamil vocal text', () => {
  assert.equal(
    preparePureTamilVocalText('ரமேஷ் கணக்குல ₹1,250 அரிசி கடன் சேவ் பண்ணிட்டேன்.'),
    'ரமேஷ் கணக்குல ஆயிரத்து இருநூற்று ஐம்பது ரூபாய் அரிசி கடன் பதிவு செஞ்சிட்டேன்.',
  );
  assert.equal(
    preparePureTamilVocalText('Rs. 500 · Ramesh — Rice'),
    'ஐநூறு ரூபாய், ரமேஷ், அரிசி',
  );
});

test('preparePureHumanVocalText converts currency naturally for Hindi, Telugu, and English', () => {
  assert.equal(
    preparePureHumanVocalText('रमेश के खाते में ₹500 चावल उधार सेव किया।', 'hi'),
    'रमेश के खाते में 500 रुपये चावल उधार सेव किया।',
  );
  assert.equal(
    preparePureHumanVocalText('రమేష్ ఖాతాలో ₹1,200 బియ్యం అప్పు సేవ్ చేశాను.', 'te'),
    'రమేష్ ఖాతాలో 1200 రూపాయలు బియ్యం అప్పు సేవ్ చేశాను.',
  );
  assert.equal(
    preparePureHumanVocalText('Saved ₹500 credit for Ramesh.', 'en'),
    'Saved 500 rupees credit for Ramesh.',
  );
});

test('getHumanVocalConfig returns authentic pure human vocal configs for Tamil, Hindi, Telugu, and English', () => {
  for (const lang of ['ta', 'hi', 'te', 'en'] as const) {
    const female = getHumanVocalConfig(lang, 'female');
    const male = getHumanVocalConfig(lang, 'male');
    assert.notEqual(female.voiceName, male.voiceName);
    assert.ok(female.stylePrompt.toLowerCase().includes('robotic'));
    assert.ok(male.stylePrompt.toLowerCase().includes('robotic'));
  }

  const taFemale = getHumanTamilVocalConfig('female');
  assert.ok(taFemale.stylePrompt.toLowerCase().includes('tamil nadu human'));
});

test('resolveVocalLanguage detects Telugu, Hindi, Tamil, and English scripts automatically in auto mode', () => {
  assert.equal(resolveVocalLanguage('auto', 'రమేష్ మొత్తం 650 రూపాయలు బాకీ ఇవ్వాలి.'), 'te');
  assert.equal(resolveVocalLanguage('auto', 'रमेश को कुल 650 रुपये बाकी देने हैं।'), 'hi');
  assert.equal(resolveVocalLanguage('auto', 'ரமேஷ் மொத்தம் 650 ரூபாய் பாக்கி தரணும்.'), 'ta');
  assert.equal(resolveVocalLanguage('auto', 'Ramesh owes a total of 650 rupees.'), 'en');
  assert.equal(resolveVocalLanguage('te', 'Hello'), 'te');
});
