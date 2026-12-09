// ChordPro: η εσωτερική μορφή των τραγουδιών ([Am]λέξη, {title: …}, {c: …}).

import { scanToken, tokenToLatin } from './chords.js';

const INLINE_CHORD = /\[([^\]]*)\]/g;
const DIRECTIVE = /^\s*\{\s*([\w-]+)\s*(?::\s*(.*?))?\s*\}\s*$/;

export const isDirective = (line) => DIRECTIVE.test(line);

export function parseDirective(line) {
  const m = DIRECTIVE.exec(line);
  return m ? { name: m[1].toLowerCase(), value: m[2] ?? '' } : null;
}

export const stripChords = (line) => line.replace(INLINE_CHORD, '');

/** Γραμμή → τμήματα [{chord, text}] για την προβολή (η συγχορδία πάνω από το κείμενό της). */
export function parseLine(line) {
  const segs = [];
  let last = 0;
  let pending = null;
  for (const m of line.matchAll(INLINE_CHORD)) {
    const text = line.slice(last, m.index);
    if (pending !== null || text) segs.push({ chord: pending, text });
    pending = m[1];
    last = m.index + m[0].length;
  }
  const tail = line.slice(last);
  if (pending !== null || tail) segs.push({ chord: pending, text: tail });
  return segs;
}

/** Όλες οι αναγνωρίσιμες συγχορδίες του σώματος, με τη σειρά. */
export function chordsOf(lines) {
  const out = [];
  for (const line of lines) {
    if (isDirective(line)) continue;
    for (const m of line.matchAll(INLINE_CHORD)) {
      const t = scanToken(m[1]);
      if (t) out.push(...t.chords);
    }
  }
  return out;
}

/** Πρώτη γραμμή με στίχο (χωρίς συγχορδίες), για την αναζήτηση. */
export function firstLyricLine(lines) {
  for (const line of lines) {
    if (isDirective(line)) continue;
    const text = stripChords(line).replace(/\s+/g, ' ').trim();
    if (/\p{L}/u.test(text)) return text;
  }
  return '';
}

export function buildChordPro({ title, key, lines }) {
  const head = [`{title: ${title}}`];
  if (key) head.push(`{key: ${key}}`);
  return [...head, ...lines].join('\n');
}

/**
 * Ανάγνωση έτοιμου ChordPro (ένα ή περισσότερα τραγούδια με {new_song}).
 * Οι συγχορδίες μέσα σε [] γράφονται λατινικά (Λα- → Am).
 */
export function parseChordPro(text) {
  const songs = [];
  let cur = { title: null, key: null, lines: [] };
  const flush = () => {
    while (cur.lines.length && !cur.lines[cur.lines.length - 1].trim()) cur.lines.pop();
    while (cur.lines.length && !cur.lines[0].trim()) cur.lines.shift();
    if (cur.title || cur.lines.length) songs.push(cur);
  };
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+$/, '');
    const d = parseDirective(line);
    if (d && (d.name === 'new_song' || d.name === 'ns')) {
      flush();
      cur = { title: null, key: null, lines: [] };
      continue;
    }
    if (d && (d.name === 'title' || d.name === 't')) { cur.title = d.value; continue; }
    if (d && d.name === 'key') { cur.key = d.value; continue; }
    cur.lines.push(d ? line.trim() : line.replace(INLINE_CHORD, (_, c) => `[${tokenToLatin(c)}]`));
  }
  flush();
  return songs;
}
