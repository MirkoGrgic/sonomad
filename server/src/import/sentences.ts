const MAX_LENGTH = 300;

/** Countries whose name needs an article inside a sentence, as in "Music of the Gambia". */
const withArticle = new Set([
  'Bahamas',
  'British Virgin Islands',
  'Cayman Islands',
  'Central African Republic',
  'Cocos (Keeling) Islands',
  'Comoros',
  'Cook Islands',
  'DR Congo',
  'Dominican Republic',
  'Falkland Islands',
  'Faroe Islands',
  'Gambia',
  'Isle of Man',
  'Maldives',
  'Marshall Islands',
  'Netherlands',
  'Northern Mariana Islands',
  'Philippines',
  'Pitcairn Islands',
  'Republic of the Congo',
  'Solomon Islands',
  'Turks and Caicos Islands',
  'United Arab Emirates',
  'United Kingdom',
  'United States',
  'United States Virgin Islands',
]);

export function countryInSentence(name: string): string {
  return withArticle.has(name) ? `the ${name}` : name;
}

/** Whole sentences from the beginning of a text, at most 300 characters. */
export function openingSentences(text: string): string | null {
  const clean = text
    .replace(/\s+/g, ' ')
    // Wikipedia leaves empty brackets where it removed a pronunciation.
    .replace(/\(\s*[;,]\s*/g, '(')
    .replace(/\s*\(\s*\)/g, '')
    .replace(/\s+([,.;])/g, '$1')
    .trim();
  let result = '';
  for (const sentence of splitSentences(clean)) {
    const longer = result ? `${result} ${sentence}` : sentence;
    if (longer.length > MAX_LENGTH) break;
    result = longer;
  }
  if (result) return result;
  if (!clean) return null;
  // One very long sentence is cut at the last word that fits.
  return `${clean.slice(0, MAX_LENGTH - 1).replace(/[\s,;:(]+\S*$/, '')}…`;
}

function splitSentences(text: string): string[] {
  const parts: string[] = [];
  let current = '';
  for (const word of text.split(' ')) {
    current = current ? `${current} ${word}` : word;
    const ends = /[.!?]["”')\]]*$/.test(word);
    // "St.", "J." and "b." do not end a sentence.
    const abbreviation = /^["“(]*(?:\p{L}|\p{Lu}\p{L}{1,2}|(?:\p{L}\.)+\p{L}|feat|approx|born)\.$/u;
    if (ends && !abbreviation.test(word)) {
      parts.push(current);
      current = '';
    }
  }
  if (current) parts.push(current);
  return parts;
}

export interface ArtistFacts {
  type: 'solo' | 'band' | null;
  city: string | null;
  country: string;
  beginYear: number | null;
}

/** For example "Band from Zagreb, Croatia, formed in 1988." The country alone is not enough. */
export function generateDescription({
  type,
  city,
  country,
  beginYear,
}: ArtistFacts): string | null {
  const year = type === null ? null : beginYear;
  if (!city && !year) return null;
  const subject = type === 'band' ? 'Band' : 'Artist';
  const place = city ? `${city}, ${countryInSentence(country)}` : countryInSentence(country);
  const start = `${subject} from ${place}`;
  if (!year) return `${start}.`;
  return `${start}${city ? ',' : ''} ${type === 'band' ? 'formed' : 'born'} in ${year}.`;
}
