import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_RETRY_SPOKEN_MESSAGE,
  TAMIL_RETRY_SPOKEN_MESSAGE,
  buildNightlyAudioSummary,
  buildSavedSpokenConfirmation,
  evaluateVoiceTransaction,
} from './voiceGuard';

test('evaluateVoiceTransaction blocks incomplete entry when amount is missing', () => {
  const outcome = evaluateVoiceTransaction({
    intent: 'LOG_TRANSACTION',
    transcript: 'Ramesh bought rice on credit',
    detectedLanguage: 'English',
    spokenResponse: '',
    confidence: 'medium',
    needsRetry: false,
    transaction: {
      customerName: 'Ramesh',
      item: 'Rice',
      amount: 0,
      type: 'credit',
    },
  });

  assert.equal(outcome.status, 'retry');
  if (outcome.status === 'retry') {
    assert.equal(outcome.retryMessage, DEFAULT_RETRY_SPOKEN_MESSAGE);
    assert.equal(outcome.spokenTamilRetry, TAMIL_RETRY_SPOKEN_MESSAGE);
    assert.ok(outcome.missingFields.includes('amount'));
  }
});

test('evaluateVoiceTransaction blocks low-confidence noisy transcription', () => {
  const outcome = evaluateVoiceTransaction({
    intent: 'LOG_TRANSACTION',
    transcript: '...background traffic... ramesh...',
    detectedLanguage: 'Tanglish',
    spokenResponse: DEFAULT_RETRY_SPOKEN_MESSAGE,
    confidence: 'low',
    needsRetry: true,
    missingFields: ['amount', 'type'],
    transaction: null,
  });

  assert.equal(outcome.status, 'retry');
  if (outcome.status === 'retry') {
    assert.equal(outcome.retryMessage, DEFAULT_RETRY_SPOKEN_MESSAGE);
  }
});

test('evaluateVoiceTransaction blocks credit entry when customer name is missing', () => {
  const outcome = evaluateVoiceTransaction({
    intent: 'LOG_TRANSACTION',
    transcript: '500 rupees rice on credit',
    detectedLanguage: 'English',
    spokenResponse: 'Saved 500 rupees credit.',
    confidence: 'high',
    needsRetry: false,
    transaction: {
      customerName: '   ',
      item: 'Rice',
      amount: 500,
      type: 'credit',
    },
  });

  assert.equal(outcome.status, 'retry');
  if (outcome.status === 'retry') {
    assert.ok(outcome.missingFields.includes('customerName'));
  }
});

test('evaluateVoiceTransaction accepts complete high-confidence credit transaction', () => {
  const outcome = evaluateVoiceTransaction({
    intent: 'LOG_TRANSACTION',
    transcript: 'Ramesh bought 500 rupees of rice on credit',
    detectedLanguage: 'English',
    spokenResponse: 'Saved 500 rupees credit for Ramesh.',
    confidence: 'high',
    needsRetry: false,
    transaction: {
      customerName: 'Ramesh',
      item: 'Rice',
      amount: 500,
      type: 'credit',
    },
  });

  assert.equal(outcome.status, 'ready');
  if (outcome.status === 'ready') {
    assert.equal(outcome.draft.customerName, 'Ramesh');
    assert.equal(outcome.draft.item, 'Rice');
    assert.equal(outcome.draft.amount, 500);
    assert.equal(outcome.draft.type, 'credit');
  }
});

test('buildSavedSpokenConfirmation produces natural pure Tamil and English spoken confirmations', () => {
  const en = buildSavedSpokenConfirmation(
    { customerName: 'Ramesh', item: 'Rice', amount: 500, type: 'credit' },
    'en',
  );
  assert.equal(en, 'Saved 500 rupees credit for Ramesh.');

  const ta = buildSavedSpokenConfirmation(
    { customerName: 'Ramesh', item: 'Rice', amount: 500, type: 'credit' },
    'ta',
  );
  assert.ok(ta.includes('ரமேஷ்') && ta.includes('₹500') && ta.includes('அரிசி') && ta.includes('பதிவு செஞ்சிட்டேன்'));
});

test('buildNightlyAudioSummary formats daily figures cleanly in Tamil and English', () => {
  const summaryEn = buildNightlyAudioSummary(
    {
      cashSales: 1840,
      creditGiven: 950,
      paymentsReceived: 300,
      expenses: 1200,
      netCashInHand: 940,
      totalPendingCredit: 2400,
      customersWithDue: 4,
      todayEntryCount: 5,
    },
    'Sri Murugan Store',
    'en',
  );
  assert.ok(summaryEn.includes('₹2,140'));
  assert.ok(summaryEn.includes('₹1,200'));
  assert.ok(summaryEn.includes('₹2,400'));

  const summaryTa = buildNightlyAudioSummary(
    {
      cashSales: 1840,
      creditGiven: 950,
      paymentsReceived: 300,
      expenses: 1200,
      netCashInHand: 940,
      totalPendingCredit: 2400,
      customersWithDue: 4,
      todayEntryCount: 5,
    },
    'Sri Murugan Store',
    'ta',
  );
  assert.ok(summaryTa.includes('இன்றைய கடை கணக்கு'));
  assert.ok(summaryTa.includes('₹2,140'));
});
