// ChordPro → HTML για την προβολή. Η συγχορδία μπαίνει πάνω από τη συλλαβή της,
// γραμμένη σωστά για τον τρέχοντα τόνο και στη σημειογραφία του χρήστη.

import { transposeChordText } from './chords.js';
import { parseDirective, parseLine } from './chordpro.js';

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const COMMENT = new Set(['c', 'comment', 'ci', 'comment_italic', 'cb', 'comment_box']);

/** Όνομα συγχορδίας/τόνου για εμφάνιση (μετατοπισμένο, στη σημειογραφία του χρήστη). */
export const displayChord = (chord, { shift = 0, key = null, notation = 'latin' } = {}) =>
  transposeChordText(chord, shift, key, notation);

/**
 * Το τραγούδι ως λίστα στοιχείων για την προβολή:
 *  { type: 'cmt', text } · { type: 'gap' } ·
 *  { type: 'line', kind, segs: [{ chord, text }] } με τις συγχορδίες ήδη έτοιμες για εμφάνιση.
 * kind: 'ch' συγχορδίες πάνω από στίχο · 'co' μόνο συγχορδίες · 'ly' μόνο στίχος.
 * opts: { shift: ημιτόνια, key: αρχικός τόνος τραγουδιού, notation: 'latin' | 'greek' }
 */
export function songLines(chordpro, opts = {}) {
  const out = [];
  for (const line of String(chordpro).split('\n')) {
    const d = parseDirective(line);
    if (d) {
      // Εμφανίζονται μόνο τα σχόλια ({c: x2}, {c: Intro})· οι άλλες οδηγίες (title, key κ.λπ.) όχι.
      if (COMMENT.has(d.name) && d.value) out.push({ type: 'cmt', text: d.value });
      continue;
    }
    if (!line.trim()) {
      out.push({ type: 'gap' });
      continue;
    }
    const segs = parseLine(line);
    if (segs.every((s) => s.chord === null)) {
      out.push({ type: 'line', kind: 'ly', segs: [{ chord: null, text: line }] });
      continue;
    }
    const shown = segs.map((s) => ({ chord: s.chord === null ? null : displayChord(s.chord, opts), text: s.text }));
    // Μόνο συγχορδίες (εισαγωγή, γέφυρα): μία σειρά, με τα αρχικά κενά ανάμεσά τους.
    const kind = segs.every((s) => !s.text.trim()) ? 'co' : 'ch';
    out.push({ type: 'line', kind, segs: shown });
  }
  return out;
}

/** Το εσωτερικό HTML μιας σειράς (ολόκληρης γραμμής ή κομματιού της όταν σπάει). */
export function rowHTML(kind, segs) {
  if (kind === 'ly') return segs.map((s) => `<span class="t">${esc(s.text)}</span>`).join('');
  if (kind === 'co') {
    return segs.map((s) => (s.chord === null ? '' : `<span class="c">${esc(s.chord)}</span>`) + esc(s.text)).join('');
  }
  return segs
    .map((s) => `<span class="sg"><span class="c">${s.chord === null ? '' : esc(s.chord)}</span><span class="t">${esc(s.text)}</span></span>`)
    .join('');
}

export const lineClass = (kind) => (kind === 'ly' ? 'ln' : `ln ${kind}`);

export function renderLines(items) {
  return items
    .map((it) => {
      if (it.type === 'cmt') return `<div class="cmt">${esc(it.text)}</div>`;
      if (it.type === 'gap') return '<div class="gap"></div>';
      return `<div class="${lineClass(it.kind)}">${rowHTML(it.kind, it.segs)}</div>`;
    })
    .join('\n');
}

export const renderSong = (chordpro, opts = {}) => renderLines(songLines(chordpro, opts));
