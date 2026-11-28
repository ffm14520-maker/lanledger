import { formatRupees } from './ledger';
export { normalizeTanglishUtterance } from './tanglishNormalize';

export function isLikelyTanglishOrTamil(text: string): boolean {
  if (/[\u0B80-\u0BFF]/.test(text)) return true;
  return /\b(rooba|kadan|bakki|vaanginaan|kuduthaan|kuduthen|kanakkula|kanakku|selavu|evvalavu|tharanum|anuppu|arisi|ennai|paruppu|sakkara|paal|thiruppi|pannitten|podu|innaikku)\b/i.test(
    text,
  );
}

export function buildTanglishBalanceReadout(params: {
  customerName: string;
  balanceOwed: number;
  shopName: string;
}): string {
  const { customerName, balanceOwed } = params;
  if (balanceOwed <= 0) {
    return `${customerName} kanakkula bakki illa, ellaam settle aayiduchu.`;
  }
  return `${customerName} innum ${formatRupees(balanceOwed)} bakki tharanum.`;
}
