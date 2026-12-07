import { en } from '@/i18n/en';

function below1000(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h > 0) parts.push(`${en.numberWords.ones[h]} ${en.numberWords.hundred}`);
  if (rest > 0) {
    if (rest < 20) parts.push(en.numberWords.ones[rest]);
    else {
      const t = en.numberWords.tens[Math.floor(rest / 10)];
      const o = rest % 10;
      parts.push(o ? `${t}-${en.numberWords.ones[o]}` : t);
    }
  }
  return parts.join(' ');
}

/** 0–999,999 in English words: 4612 → "four thousand six hundred twelve" (A15). */
export function numberToWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999_999) throw new RangeError('numberToWords: 0–999999');
  if (n === 0) return en.numberWords.ones[0];
  const thousands = Math.floor(n / 1000);
  const rest = n % 1000;
  const parts: string[] = [];
  if (thousands > 0) parts.push(`${below1000(thousands)} ${en.numberWords.thousand}`);
  if (rest > 0) parts.push(below1000(rest));
  return parts.join(' ');
}
