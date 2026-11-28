import type {
  CustomerSummary,
  DailyMetrics,
  LedgerTransaction,
  ManualEntryDraft,
  ReminderLanguage,
  TransactionType,
  ValidationErrors,
} from '../types/ledger';

export const TRANSACTION_LABELS: Record<TransactionType, string> = {
  credit: 'Credit Given',
  sale: 'Cash Sale',
  payment: 'Payment Received',
  expense: 'Expense',
};

export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Formats an INR amount using Indian numbering commas (e.g., 1,25,000).
 */
export function formatRupees(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
  const isNegative = safe < 0;
  const abs = Math.abs(safe);
  const hasFraction = Math.abs(abs - Math.round(abs)) > 0.001;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(abs);
  return `${isNegative ? '-₹' : '₹'}${formatted}`;
}

export function formatRelativeTime(isoString: string, now: Date = new Date()): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  const timeStr = date.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  if (isSameDay) return `Today, ${timeStr}`;
  if (isYesterday) return `Yesterday, ${timeStr}`;

  const dateStr = date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
  return `${dateStr}, ${timeStr}`;
}

/**
 * Aggregates customer khata balances across all non-expense transactions.
 * Expenses are supplier payouts and do not count as customer credit owed.
 */
export function computeCustomerSummaries(
  transactions: LedgerTransaction[],
  phoneDirectory: Record<string, string> = {},
  remindedMap: Record<string, string> = {},
): CustomerSummary[] {
  const map = new Map<string, CustomerSummary>();

  for (const tx of transactions) {
    if (tx.type === 'expense') continue;
    const trimmed = tx.customerName.trim();
    if (!trimmed || normalizeName(trimmed) === 'walk-in counter' || normalizeName(trimmed) === 'cash customer') {
      continue;
    }

    const key = normalizeName(trimmed);
    const existing = map.get(key);

    if (!existing) {
      map.set(key, {
        name: trimmed,
        normalizedKey: key,
        phone: tx.phone || phoneDirectory[key] || '',
        totalCredit: tx.type === 'credit' ? tx.amount : 0,
        totalPayments: tx.type === 'payment' ? tx.amount : 0,
        totalCashSales: tx.type === 'sale' ? tx.amount : 0,
        balanceOwed: 0,
        transactionCount: 1,
        lastActivity: tx.timestamp,
        lastRemindedAt: remindedMap[key],
      });
    } else {
      if (tx.type === 'credit') existing.totalCredit += tx.amount;
      if (tx.type === 'payment') existing.totalPayments += tx.amount;
      if (tx.type === 'sale') existing.totalCashSales += tx.amount;
      existing.transactionCount += 1;
      if (!existing.phone && (tx.phone || phoneDirectory[key])) {
        existing.phone = tx.phone || phoneDirectory[key] || '';
      }
      if (new Date(tx.timestamp).getTime() > new Date(existing.lastActivity).getTime()) {
        existing.lastActivity = tx.timestamp;
      }
      if (remindedMap[key]) {
        existing.lastRemindedAt = remindedMap[key];
      }
    }
  }

  const summaries: CustomerSummary[] = [];
  for (const summary of map.values()) {
    summary.balanceOwed = Math.max(0, Math.round((summary.totalCredit - summary.totalPayments) * 100) / 100);
    summaries.push(summary);
  }

  return summaries.sort((a, b) => {
    if (b.balanceOwed !== a.balanceOwed) return b.balanceOwed - a.balanceOwed;
    return new Date(b.lastActivity).getTime() - new Date(a.lastActivity).getTime();
  });
}

export function findCustomerByName(
  summaries: CustomerSummary[],
  queryName: string,
): CustomerSummary | undefined {
  const target = normalizeName(queryName);
  if (!target) return undefined;

  const exact = summaries.find((c) => c.normalizedKey === target);
  if (exact) return exact;

  return summaries.find(
    (c) => c.normalizedKey.includes(target) || target.includes(c.normalizedKey),
  );
}

/**
 * Computes daily counter metrics plus overall pending customer credit.
 */
export function computeDailyMetrics(
  transactions: LedgerTransaction[],
  now: Date = new Date(),
): DailyMetrics {
  let cashSales = 0;
  let creditGiven = 0;
  let paymentsReceived = 0;
  let expenses = 0;
  let todayEntryCount = 0;

  for (const tx of transactions) {
    const d = new Date(tx.timestamp);
    const isToday =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();

    if (isToday) {
      todayEntryCount += 1;
      if (tx.type === 'sale') cashSales += tx.amount;
      if (tx.type === 'credit') creditGiven += tx.amount;
      if (tx.type === 'payment') paymentsReceived += tx.amount;
      if (tx.type === 'expense') expenses += tx.amount;
    }
  }

  const summaries = computeCustomerSummaries(transactions);
  const totalPendingCredit = summaries.reduce((sum, c) => sum + c.balanceOwed, 0);
  const customersWithDue = summaries.filter((c) => c.balanceOwed > 0).length;
  const netCashInHand = cashSales + paymentsReceived - expenses;

  return {
    cashSales,
    creditGiven,
    paymentsReceived,
    expenses,
    netCashInHand,
    totalPendingCredit,
    customersWithDue,
    todayEntryCount,
  };
}

export function filterTransactions(
  transactions: LedgerTransaction[],
  options: { typeFilter: 'all' | TransactionType; searchQuery: string },
): LedgerTransaction[] {
  const q = options.searchQuery.trim().toLowerCase();
  return transactions.filter((tx) => {
    if (options.typeFilter !== 'all' && tx.type !== options.typeFilter) {
      return false;
    }
    if (!q) return true;
    return (
      tx.customerName.toLowerCase().includes(q) ||
      tx.item.toLowerCase().includes(q) ||
      TRANSACTION_LABELS[tx.type].toLowerCase().includes(q) ||
      String(tx.amount).includes(q)
    );
  });
}

export function validateManualEntry(draft: ManualEntryDraft): ValidationErrors {
  const errors: ValidationErrors = {};
  const amountNum = Number(draft.amount);

  if (!draft.item.trim()) {
    errors.item = 'Enter an item or description (e.g., Rice 5kg, Milk supply).';
  }

  if (!draft.amount.trim() || !Number.isFinite(amountNum) || amountNum <= 0) {
    errors.amount = 'Enter a valid amount greater than ₹0.';
  } else if (amountNum > 10000000) {
    errors.amount = 'Amount seems unusually high. Please check the digits.';
  }

  if ((draft.type === 'credit' || draft.type === 'payment') && !draft.customerName.trim()) {
    errors.customerName = 'Customer name is required for credit or payment entries.';
  }

  return errors;
}

export function buildWhatsAppReminderMessage(params: {
  customerName: string;
  balanceOwed: number;
  shopName: string;
  upiId: string;
  language: ReminderLanguage;
}): string {
  const amountText = formatRupees(params.balanceOwed);
  const { customerName, shopName, upiId, language } = params;

  switch (language) {
    case 'ta':
      return `வணக்கம் ${customerName}, ${shopName}-இல் உங்கள் பாக்கி தொகை ${amountText} உள்ளது. வசதிப்பட்டால் UPI (${upiId}) அல்லது கடையில் செலுத்தவும். நன்றி!`;
    case 'hi':
      return `नमस्ते ${customerName} जी, ${shopName} में आपका बकाया हिसाब ${amountText} है। कृपया सुविधा अनुसार UPI (${upiId}) या दुकान पर भुगतान करें। धन्यवाद!`;
    case 'te':
      return `నమస్కారం ${customerName} గారు, ${shopName} లో మీ బాకీ మొత్తం ${amountText} ఉంది. దయచేసి మీ వీలును బట్టి UPI (${upiId}) ద్వారా లేదా దుకాణంలో చెల్లించండి. ధన్యవాదాలు!`;
    case 'kn':
      return `ನಮಸ್ಕಾರ ${customerName}, ${shopName} ನಲ್ಲಿ ನಿಮ್ಮ ಬಾಕಿ ಮೊತ್ತ ${amountText} ಇದೆ. ದಯವಿಟ್ಟು UPI (${upiId}) ಮೂಲಕ ಅಥವಾ ಅಂಗಡಿಯಲ್ಲಿ ಪಾವತಿಸಿ. ಧನ್ಯವಾದಗಳು!`;
    case 'en':
    default:
      return `Namaste ${customerName}, this is a gentle reminder from ${shopName}. Your pending khata balance is ${amountText}. You can settle at the counter or via UPI (${upiId}). Thank you!`;
  }
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  const normalizedPhone = digits.length === 10 ? `91${digits}` : digits;
  const encoded = encodeURIComponent(message);
  return normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export function buildTransactionsCsv(transactions: LedgerTransaction[]): string {
  const headers = [
    'Date',
    'Customer / Party',
    'Phone',
    'Type',
    'Item / Details',
    'Amount (INR)',
    'Source',
    'Language',
  ];
  const escapeCsv = (value: string) => {
    const safe = value.replace(/"/g, '""');
    return /[",\r\n]/.test(safe) ? `"${safe}"` : safe;
  };
  const rows = transactions.map((tx) =>
    [
      new Date(tx.timestamp).toLocaleString('en-IN'),
      tx.customerName,
      tx.phone ?? '',
      TRANSACTION_LABELS[tx.type],
      tx.item,
      String(tx.amount),
      tx.source,
      tx.languageSpoken ?? '',
    ]
      .map(escapeCsv)
      .join(','),
  );
  return [headers.join(','), ...rows].join('\n');
}

export function getCsvBackupFilename(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `lanledger-backup-${year}-${month}-${day}.csv`;
}

export function buildSpokenAnswerFallback(params: {
  customerName?: string | null;
  scope: 'customer' | 'total_pending' | 'daily_summary';
  transactions: LedgerTransaction[];
}): { answerText: string; matchedCustomer?: CustomerSummary } {
  const summaries = computeCustomerSummaries(params.transactions);
  const metrics = computeDailyMetrics(params.transactions);

  if (params.scope === 'customer' && params.customerName) {
    const match = findCustomerByName(summaries, params.customerName);
    if (!match) {
      return {
        answerText: `No credit record found for ${params.customerName} in your ledger yet.`,
      };
    }
    if (match.balanceOwed === 0) {
      return {
        answerText: `${match.name} has zero pending balance. All accounts are settled.`,
        matchedCustomer: match,
      };
    }
    return {
      answerText: `${match.name} currently owes ${formatRupees(match.balanceOwed)} across ${match.transactionCount} ledger entries.`,
      matchedCustomer: match,
    };
  }

  if (params.scope === 'total_pending') {
    return {
      answerText: `Total pending customer credit is ${formatRupees(metrics.totalPendingCredit)} across ${metrics.customersWithDue} customers.`,
    };
  }

  return {
    answerText: `Today's cash sales are ${formatRupees(metrics.cashSales)}, credit given is ${formatRupees(metrics.creditGiven)}, expenses are ${formatRupees(metrics.expenses)}, and net cash in hand is ${formatRupees(metrics.netCashInHand)}.`,
  };
}
