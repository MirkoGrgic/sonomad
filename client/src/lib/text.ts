/** MusicBrainz writes genres in small letters. */
export const sentenceCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** For example "1 artist" and "1,526 artists". */
export const count = (amount: number, noun: string) =>
  `${amount.toLocaleString('en')} ${noun}${amount === 1 ? '' : 's'}`;

/** For searching: without accents and capital letters, so "cote" finds "Côte d'Ivoire". */
export const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** For example "26 Dec 2026". */
export const formatDate = (date: string) =>
  new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
