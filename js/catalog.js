// Κατάλογος δισκογραφίας: σύγκριση με τη βιβλιοθήκη μέσω κανονικοποιημένων τίτλων.
// Ο κατάλογος έχει μόνο δίσκους, χρονιές και τίτλους. Η λίστα «παίζεται live» μένει στη συσκευή.

import { normalizeText } from './text.js';

const collator = new Intl.Collator('el', { sensitivity: 'base' });

/** Κλειδί σύγκρισης: κανονικοποίηση, χωρίς παρένθεση στο τέλος (π.χ. «Ξημερώνει (2)»). */
export const matchKey = (title) =>
  normalizeText(String(title ?? '').replace(/\s*[([][^)\]]*[)\]]\s*$/, ''));

/** Σύνδεσμος αναζήτησης στο Google για τραγούδι που λείπει. */
export const searchUrl = (title, suffix = '') =>
  `https://www.google.com/search?q=${encodeURIComponent(`${title} ${suffix}`.trim())}`;

/** Λίστα live από κείμενο: ένας τίτλος ανά γραμμή, χωρίς κουκκίδες/αρίθμηση, χωρίς διπλά. */
export function parseLiveList(text) {
  const out = [];
  const seen = new Set();
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.replace(/^\s*(?:[-*•–]|\d{1,3}[.)])\s+/, '').trim();
    if (!line || line.startsWith('#')) continue;
    const k = matchKey(line);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(line);
  }
  return out;
}

/** Βάζει ή βγάζει έναν τίτλο από τη λίστα live. */
export function toggleLive(list, title) {
  const k = matchKey(title);
  return list.some((t) => matchKey(t) === k) ? list.filter((t) => matchKey(t) !== k) : [...list, title];
}

// Κομμάτι: "Τίτλος" ή { title, aka: [εναλλακτικοί τίτλοι], key: κλειδί σύγκρισης όταν δύο
// διαφορετικά τραγούδια έχουν τον ίδιο τίτλο (π.χ. διασκευή με ίδιο όνομα) }.
const trackOf = (t) => (typeof t === 'string'
  ? { title: t, aka: [], key: null }
  : { title: t.title, aka: t.aka || [], key: t.key || null });

// Πού «ανήκει» ένα τραγούδι που υπάρχει σε πολλές κυκλοφορίες: πρώτα στούντιο/συνεργασία, μετά single/EP, μετά live.
const KIND_RANK = { studio: 0, collab: 0, single: 1, ep: 1, live: 2 };

/**
 * Συνδυάζει κατάλογο, βιβλιοθήκη και λίστα live.
 * Ένα τραγούδι που υπάρχει σε περισσότερες κυκλοφορίες εμφανίζεται μία φορά: στον πρώτο στούντιο δίσκο
 * που το έχει, αλλιώς στο πρώτο single/EP, αλλιώς στο πρώτο live. Οι δίσκοι εμφανίζονται χρονολογικά.
 */
export function buildCatalogView(catalog, songs, live = []) {
  const lib = new Map();
  for (const s of songs) {
    const k = matchKey(s.title);
    if (k && !lib.has(k)) lib.set(k, s);
  }
  const liveKeys = new Set(live.map(matchKey));
  const byKey = new Map();
  const entries = [];
  const indexed = (catalog.albums || []).map((a, i) => ({ a, i, tracks: [] }));
  const year = (x) => x.a.year || 9999;
  const rank = (x) => KIND_RANK[x.a.kind] ?? 1;
  for (const x of [...indexed].sort((p, q) => rank(p) - rank(q) || year(p) - year(q) || p.i - q.i)) {
    for (const raw of x.a.tracks || []) {
      const t = trackOf(raw);
      const keys = [t.key || t.title, ...t.aka].map(matchKey).filter(Boolean);
      if (keys.some((k) => byKey.has(k))) continue;
      const song = keys.map((k) => lib.get(k)).find(Boolean) || null;
      const entry = {
        title: t.title, keys, album: x.a.title, year: x.a.year ?? null, artist: x.a.artist ?? '',
        song, live: keys.some((k) => liveKeys.has(k)),
      };
      for (const k of keys) byKey.set(k, entry);
      entries.push(entry);
      x.tracks.push(entry);
    }
  }
  const albums = [...indexed]
    .sort((p, q) => year(p) - year(q) || p.i - q.i)
    .map((x) => ({ title: x.a.title, year: x.a.year ?? null, artist: x.a.artist ?? '', kind: x.a.kind ?? '', tracks: x.tracks }));

  const liveEntries = live.map((title) => {
    const k = matchKey(title);
    const cat = byKey.get(k);
    return cat
      ? { ...cat, inCatalog: true }
      : { title, keys: [k], album: null, year: null, artist: '', song: lib.get(k) || null, live: true, inCatalog: false };
  });
  const order = (a, b) => Number(Boolean(a.song)) - Number(Boolean(b.song)) || collator.compare(a.title, b.title);
  liveEntries.sort(order);

  const unmatched = songs
    .filter((s) => !byKey.has(matchKey(s.title)))
    .map((s) => s.title)
    .sort(collator.compare);

  const have = entries.filter((e) => e.song).length;
  return {
    albums,
    live: liveEntries,
    unmatched,
    summary: {
      total: entries.length,
      have,
      missing: entries.length - have,
      liveMissing: liveEntries.filter((e) => !e.song).length,
    },
  };
}
