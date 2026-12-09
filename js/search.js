// Αναζήτηση με 2–3 γράμματα σε τίτλο και πρώτη γραμμή στίχου.
// Αγνοεί τόνους, διαλυτικά, κεφαλαία, τελικό σίγμα (βλ. text.js).

import { normalizeText } from './text.js';

const collator = new Intl.Collator('el', { sensitivity: 'base', numeric: true });
export const byTitle = (a, b) => collator.compare(a.title, b.title);

/**
 * Κατάταξη: 0 ο τίτλος αρχίζει έτσι · 1 λέξη του τίτλου αρχίζει έτσι · 2 μέσα στον τίτλο ·
 * 3 λέξη της πρώτης γραμμής αρχίζει έτσι · 4 μέσα στην πρώτη γραμμή.
 * Κενό ερώτημα → όλα αλφαβητικά.
 */
export function searchSongs(songs, query) {
  const q = normalizeText(query);
  if (!q) return [...songs].sort(byTitle);
  const ranked = [];
  for (const s of songs) {
    const t = normalizeText(s.title);
    const f = normalizeText(s.firstLine);
    let rank = -1;
    if (t.startsWith(q)) rank = 0;
    else if ((' ' + t).includes(' ' + q)) rank = 1;
    else if (t.includes(q)) rank = 2;
    else if ((' ' + f).includes(' ' + q)) rank = 3;
    else if (f.includes(q)) rank = 4;
    if (rank >= 0) ranked.push({ s, rank });
  }
  return ranked.sort((a, b) => a.rank - b.rank || byTitle(a.s, b.s)).map((r) => r.s);
}
