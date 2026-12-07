import { numberWords } from '@/i18n/en';

function below1000(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h > 0) parts.push(`${numberWords.ones[h]} ${numberWords.hundred}`);
  if (rest > 0) {
    if (rest < 20) parts.push(numberWords.ones[rest]);
    else {
      const t = numberWords.tens[Math.floor(rest / 10)];
      const o = rest % 10;
      parts.push(o ? `${t}-${numberWords.ones[o]}` : t);
    }
  }
  return parts.join(' ');
}

/** 0–999,999 in English words: 4612 → "four thousand six hundred twelve" (A15). */
export function numberToWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999_999) throw new RangeError('numberToWords: 0–999999');
  if (n === 0) return numberWords.ones[0];
  const thousands = Math.floor(n / 1000);
  const rest = n % 1000;
  const parts: string[] = [];
  if (thousands > 0) parts.push(`${below1000(thousands)} ${numberWords.thousand}`);
  if (rest > 0) parts.push(below1000(rest));
  return parts.join(' ');
}
