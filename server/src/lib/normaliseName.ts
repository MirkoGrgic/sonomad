/** Letters that Unicode does not split into a base letter and an accent. */
const specialLetters: Record<string, string> = {
  đ: 'd',
  ð: 'd',
  ø: 'o',
  ł: 'l',
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  þ: 'th',
  ı: 'i',
};

/**
 * Makes names comparable in every script: lower case, without accents, punctuation and spaces.
 * Only accents of the European scripts are removed, because marks carry vowels in many others.
 */
export function normaliseName(name: string): string {
  const compatible = name.normalize('NFKD').toLowerCase();
  const letters = compatible
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]/gu, '')
    .replace(/[đðøłßæœþı]/g, (letter) => specialLetters[letter] ?? letter);
  // Names such as "!!!" consist only of punctuation.
  return letters || compatible.replace(/\s/g, '');
}
