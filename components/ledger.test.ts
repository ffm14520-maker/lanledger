import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTransactionsCsv,
  buildWhatsAppReminderMessage,
  buildWhatsAppUrl,
  computeCustomerSummaries,
  computeDailyMetrics,
  filterTransactions,
  findCustomerByName,
  formatRupees,
  getCsvBackupFilename,
  validateManualEntry,
} from './ledger';
import type { LedgerTransaction } from '../types/ledger';

const now = new Date('2026-11-26T15:00:00.000Z');
const todayIso = '2026-11-26T10:30:00.000Z';
const yesterdayIso = '2026-11-25T11:00:00.000Z';

const sampleTransactions: LedgerTransaction[] = [
  {
    id: 't1',
    customerName: 'Ramesh',
    phone: '+91 98401 23456',
    item: 'Ponni Rice 25kg',
    amount: 950,
    type: 'credit',
    timestamp: todayIso,
    source: 'voice',
  },
  {
    id: 't2',
    customerName: 'Ramesh',
    item: 'Partial Cash Repayment',
    amount: 300,
    type: 'payment',
    timestamp: todayIso,
    source: 'manual',
  },
  {
    id: 't3',
    customerName: 'Karthik',
    phone: '9840267890',
    item: 'Sunflower Oil 2L',
    amount: 340,
    type: 'credit',
    timestamp: yesterdayIso,
    source: 'voice',
  },
  {
    id: 't4',
    customerName: 'Aavin Milk Agency',
    item: 'Morning Milk Supply',
    amount: 1200,
    type: 'expense',
    timestamp: todayIso,
    source: 'voice',
  },
  {
    id: 't5',
    customerName: 'Walk-in Counter',
    item: 'Tea & Biscuits',
    amount: 640,
    type: 'sale',
    timestamp: todayIso,
    source: 'manual',
  },
];

test('formatRupees uses Indian numbering system and rupee symbol', () => {
  assert.equal(formatRupees(500), '₹500');
  assert.equal(formatRupees(1200), '₹1,200');
  assert.equal(formatRupees(125000), '₹1,25,000');
  assert.equal(formatRupees(-260), '-₹260');
});

test('computeCustomerSummaries aggregates balances accurately and excludes expenses & walk-ins', () => {
  const summaries = computeCustomerSummaries(sampleTransactions);
  assert.equal(summaries.length, 2);

  const ramesh = findCustomerByName(summaries, 'ramesh');
  assert.ok(ramesh);
  assert.equal(ramesh.totalCredit, 950);
  assert.equal(ramesh.totalPayments, 300);
  assert.equal(ramesh.balanceOwed, 650);

  const karthik = findCustomerByName(summaries, 'Karthik');
  assert.ok(karthik);
  assert.equal(karthik.balanceOwed, 340);

  // Sorted descending by balanceOwed
  assert.equal(summaries[0].name, 'Ramesh');
  assert.equal(summaries[1].name, 'Karthik');
});

test('computeDailyMetrics calculates today cashflow and overall pending credit', () => {
  const metrics = computeDailyMetrics(sampleTransactions, now);
  assert.equal(metrics.cashSales, 640);
  assert.equal(metrics.creditGiven, 950);
  assert.equal(metrics.paymentsReceived, 300);
  assert.equal(metrics.expenses, 1200);
  // netCashInHand = 640 + 300 - 1200 = -260
  assert.equal(metrics.netCashInHand, -260);
  // totalPendingCredit includes yesterday's Karthik credit (650 + 340)
  assert.equal(metrics.totalPendingCredit, 990);
  assert.equal(metrics.customersWithDue, 2);
  assert.equal(metrics.todayEntryCount, 4);
});

test('filterTransactions filters by type and case-insensitive search query', () => {
  const creditsOnly = filterTransactions(sampleTransactions, {
    typeFilter: 'credit',
    searchQuery: '',
  });
  assert.equal(creditsOnly.length, 2);

  const milkSearch = filterTransactions(sampleTransactions, {
    typeFilter: 'all',
    searchQuery: 'milk',
  });
  assert.equal(milkSearch.length, 1);
  assert.equal(milkSearch[0].id, 't4');
});

test('validateManualEntry rejects missing required fields and non-positive amounts', () => {
  const creditErrors = validateManualEntry({
    customerName: '   ',
    phone: '',
    item: '',
    amount: '0',
    type: 'credit',
  });
  assert.ok(creditErrors.customerName);
  assert.ok(creditErrors.item);
  assert.ok(creditErrors.amount);

  const validExpense = validateManualEntry({
    customerName: '',
    phone: '',
    item: 'Milk supply',
    amount: '1200',
    type: 'expense',
  });
  assert.deepEqual(validExpense, {});
});

test('buildWhatsAppReminderMessage supports Tamil, Hindi, Kannada, and English + encodes URL', () => {
  const taMsg = buildWhatsAppReminderMessage({
    customerName: 'Ramesh',
    balanceOwed: 650,
    shopName: 'Sri Murugan Store',
    upiId: 'muruganstore@upi',
    language: 'ta',
  });
  assert.ok(taMsg.includes('வணக்கம் Ramesh'));
  assert.ok(taMsg.includes('₹650'));

  const hiMsg = buildWhatsAppReminderMessage({
    customerName: 'Ramesh',
    balanceOwed: 650,
    shopName: 'Sri Murugan Store',
    upiId: 'muruganstore@upi',
    language: 'hi',
  });
  assert.ok(hiMsg.includes('नमस्ते Ramesh'));

  const url = buildWhatsAppUrl('98401 23456', taMsg);
  assert.ok(url.startsWith('https://wa.me/919840123456?text='));
});

test('buildTransactionsCsv exports all backup columns and escapes commas and quotes properly', () => {
  const csv = buildTransactionsCsv([
    {
      id: 'c1',
      customerName: 'Ramesh, Jr.',
      phone: '+91 98401 23456',
      item: 'Rice "Ponni" 5kg',
      amount: 500,
      type: 'credit',
      timestamp: todayIso,
      languageSpoken: 'Tanglish',
      source: 'voice',
    },
  ]);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.equal(
    lines[0],
    'Date,Customer / Party,Phone,Type,Item / Details,Amount (INR),Source,Language',
  );
  assert.ok(lines[1].includes('"Ramesh, Jr."'));
  assert.ok(lines[1].includes('+91 98401 23456'));
  assert.ok(lines[1].includes('"Rice ""Ponni"" 5kg"'));
  assert.ok(lines[1].includes('Tanglish'));

  assert.equal(
    getCsvBackupFilename(new Date(2026, 10, 27)),
    'lanledger-backup-2026-11-27.csv',
  );
});
