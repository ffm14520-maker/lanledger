/**
 * Normalizes common colloquial Tamil / Tanglish speech-to-text mishearings and spoken
 * Tamil number words into clear retail cues while preserving the speaker's intent.
 */
const TANGLISH_SPOKEN_NUMBERS: Array<[RegExp, string]> = [
  [/\baayirathi\s+(?:irunooru|eranooru)\b/gi, '1200'],
  [/\baayirathi\s+(?:ainooru|anju\s*nooru)\b/gi, '1500'],
  [/\bondrai\s+aayiram\b|\bonnarai\s+aayiram\b/gi, '1500'],
  [/\brendayiram\b|\brendu\s+aayiram\b/gi, '2000'],
  [/\bmoonayiram\b|\bmoonu\s+aayiram\b/gi, '3000'],
  [/\bnaalayiram\b|\bnaalu\s+aayiram\b/gi, '4000'],
  [/\banjayiram\b|\banju\s+aayiram\b/gi, '5000'],
  [/\baayiram\b|\bor[ua]\s+aayiram\b|\bayiram\b/gi, '1000'],
  [/\bthollayiram\b/gi, '900'],
  [/\bennooru\b/gi, '800'],
  [/\bezhunooru\b|\belunooru\b/gi, '700'],
  [/\baaranooru\b|\barunooru\b/gi, '600'],
  [/\bainooru\b|\banju\s+nooru\b|\banjnooru\b/gi, '500'],
  [/\bnaanooru\b|\bnaalu\s+nooru\b/gi, '400'],
  [/\bmunnooru\b|\bmoonu\s+nooru\b|\bmoonnooru\b/gi, '300'],
  [/\birunooru\b|\beranooru\b|\brendu\s+nooru\b/gi, '200'],
  [/\bnooru\b/gi, '100'],
  [/\bthonnooru\b/gi, '90'],
  [/\benbathu\b|\bembathu\b/gi, '80'],
  [/\bezhubathu\b|\belubathu\b/gi, '70'],
  [/\barubathu\b|\baarubathu\b/gi, '60'],
  [/\bambathu\b|\baimbathu\b/gi, '50'],
  [/\bnaappathu\b|\bnaalpathu\b/gi, '40'],
  [/\bmuppathu\b/gi, '30'],
  [/\birubathu\b|\beruvathu\b/gi, '20'],
];

const TANGLISH_PHONETIC_FIXES: Array<[RegExp, string]> = [
  [/\b(?:roobai|rubai|ruba|rupa|ruva|rubees|roopai)\b/gi, 'rooba'],
  [/\b(?:baakki|baaki|backy|baki|bhakki|paakki)\b/gi, 'bakki'],
  [/\b(?:kadam|kaden|kattan|kadhan|kadaan)\b/gi, 'kadan'],
  [/\b(?:evlo|yevlo|yevvalavu|evvalvu|evvalav)\b/gi, 'evvalavu'],
  [/\b(?:vanginan|vaanginan|vanginen|vaanginen|vanginar|vaangunaaru|vaangitaaru|vaanginaanga)\b/gi, 'vaanginaan'],
  [/\b(?:kuduthan|koduthaan|koduthan|kuduthar|kuduthaaru|koduthaaru|kuduthaanga)\b/gi, 'kuduthaan'],
  [/\b(?:kuduthaen|koduthen|koduthaen|kuduthuten)\b/gi, 'kuduthen'],
  [/\b(?:kanakkula|kanakula|kanaku\s+la|kanakkil)\b/gi, 'kanakkula'],
  [/\b(?:podunga|pottudu|ezhuthiko|eluthiko|ezhuthunga|eluthunga)\b/gi, 'podu'],
  [/\b(?:selavu|chelavu|salavu|celavu)\b/gi, 'selavu'],
  [/\b(?:thirupi|tiruppi|thiruppi)\b/gi, 'thiruppi'],
  [/\b(?:anupu|annuppu|anuppunga)\b/gi, 'anuppu'],
  [/\b(?:tharanumga|tharanunga|kodukkanum|kudukkanum)\b/gi, 'tharanum'],
];

export function normalizeTanglishUtterance(raw: string): string {
  let normalized = raw.trim().replace(/\s+/g, ' ');
  for (const [pattern, replacement] of TANGLISH_SPOKEN_NUMBERS) {
    normalized = normalized.replace(pattern, replacement);
  }
  for (const [pattern, replacement] of TANGLISH_PHONETIC_FIXES) {
    normalized = normalized.replace(pattern, replacement);
  }
  return normalized;
}
