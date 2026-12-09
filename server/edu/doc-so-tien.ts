/**
 * An amount of dong in Vietnamese words, for the receipt (L3-5): 1.500.000 → "Một triệu năm trăm nghìn đồng".
 *
 * The usual spelling rules of a receipt:
 * - "linh" fills an empty tens place inside a group ("một nghìn không trăm linh năm");
 * - "mốt" after a tens place of two or more ("hai mươi mốt"), "một" after "mười" or alone;
 * - "lăm" for a 5 after any tens place ("mười lăm", "hai mươi lăm"), "năm" alone;
 * - groups of three digits are "nghìn", "triệu" and "tỷ" (a number of billions is read first and followed by "tỷ").
 */
const DIGITS = [
  'không',
  'một',
  'hai',
  'ba',
  'bốn',
  'năm',
  'sáu',
  'bảy',
  'tám',
  'chín',
] as const;

const BELOW_BILLION = ['', 'nghìn', 'triệu'] as const;

/** A group of three digits (1…999) in words; `full` keeps a leading "không trăm" (a group that follows another one). */
function groupWords(value: number, full: boolean): string {
  const hundreds = Math.floor(value / 100);
  const tens = Math.floor((value % 100) / 10);
  const ones = value % 10;
  const parts: string[] = [];
  if (hundreds > 0) parts.push(`${DIGITS[hundreds]} trăm`);
  else if (full) parts.push('không trăm');
  if (tens > 1) parts.push(`${DIGITS[tens]} mươi`);
  else if (tens === 1) parts.push('mười');
  else if (ones > 0 && (hundreds > 0 || full)) parts.push('linh');
  if (ones > 0) {
    if (tens > 1 && ones === 1) parts.push('mốt');
    else if (tens >= 1 && ones === 5) parts.push('lăm');
    else parts.push(DIGITS[ones] ?? '');
  }
  return parts.join(' ');
}

/** Words of 1…999.999.999; `follows` is true when words of a larger part came before (it keeps "không trăm"). */
function belowBillion(value: number, follows: boolean): string {
  const words: string[] = [];
  let started = follows;
  for (let index = 2; index >= 0; index -= 1) {
    const group = Math.floor(value / 1000 ** index) % 1000;
    if (group === 0) continue;
    words.push(
      `${groupWords(group, started)} ${BELOW_BILLION[index] ?? ''}`.trim(),
    );
    started = true;
  }
  return words.join(' ');
}

/** Words of a non-negative whole number, without the currency. */
export function docSo(value: number): string {
  if (!Number.isSafeInteger(value) || value < 0)
    throw new RangeError('docSo needs a non-negative safe integer');
  if (value === 0) return DIGITS[0];
  const billions = Math.floor(value / 1_000_000_000);
  const rest = value % 1_000_000_000;
  if (billions === 0) return belowBillion(rest, false);
  const head = `${docSo(billions)} tỷ`;
  return rest === 0 ? head : `${head} ${belowBillion(rest, true)}`;
}

/** "Một triệu năm trăm nghìn đồng": the words of an amount of dong, first letter in capitals, with the currency. */
export function docSoTien(value: number): string {
  const words = `${docSo(value)} đồng`;
  return words.charAt(0).toLocaleUpperCase('vi-VN') + words.slice(1);
}
