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
 * opts: { shift: ημιτόνια, key: αρχικός τόνος τραγουδιού, notation: 'latin' | 'greek' }
 */
export function renderSong(chordpro, opts = {}) {
  const out = [];
  for (const line of String(chordpro).split('\n')) {
    const d = parseDirective(line);
    if (d) {
      // Εμφανίζονται μόνο τα σχόλια ({c: x2}, {c: Intro})· οι άλλες οδηγίες (title, key κ.λπ.) όχι.
      if (COMMENT.has(d.name) && d.value) out.push(`<div class="cmt">${esc(d.value)}</div>`);
      continue;
    }
    if (!line.trim()) {
      out.push('<div class="gap"></div>');
      continue;
    }
    const segs = parseLine(line);
    if (segs.every((s) => s.chord === null)) {
      out.push(`<div class="ln"><span class="t">${esc(line)}</span></div>`);
      continue;
    }
    // Μόνο συγχορδίες (εισαγωγή, γέφυρα): μία σειρά, με τα αρχικά κενά ανάμεσά τους.
    if (segs.every((s) => !s.text.trim())) {
      const html = segs
        .map((s) => (s.chord === null ? '' : `<span class="c">${esc(displayChord(s.chord, opts))}</span>`) + esc(s.text))
        .join('');
      out.push(`<div class="ln co">${html}</div>`);
      continue;
    }
    const html = segs
      .map((s) => {
        const c = s.chord === null ? '' : esc(displayChord(s.chord, opts));
        return `<span class="sg"><span class="c">${c}</span><span class="t">${esc(s.text)}</span></span>`;
      })
      .join('');
    out.push(`<div class="ln ch">${html}</div>`);
  }
  return out.join('\n');
}
