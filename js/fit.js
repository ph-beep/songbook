// Αυτόματο μέγεθος γραμμάτων ανά τραγούδι και σπάσιμο όσων γραμμών δεν χωράνε.
// Κανόνας: η συγχορδία μένει πάντα πάνω από τη συλλαβή της. Μια γραμμή σπάει μόνο σε κενό
// ανάμεσα σε λέξεις, κατά προτίμηση ακριβώς πριν από συγχορδία· η συνέχεια πάει από κάτω
// με εσοχή και ↪.

import { rowHTML, lineClass } from './render.js';

// Οριζόντια το πλάτος περισσεύει και λείπει ύψος: μικρότερο ανώτατο, για να φαίνονται περισσότεροι στίχοι.
export const FONT = { base: 20, min: 16, max: 24, maxLandscape: 20, floor: 10, ceil: 44 };
export const INDENT_EM = 1.2; // ίδιο με το --indent του CSS
const PREFER_CHORD = 0.6; // σπάσιμο πριν από συγχορδία, αν η σειρά γεμίζει τουλάχιστον τόσο

/** Το μεγαλύτερο μέγεθος (px) στο οποίο χωράει η μεγαλύτερη γραμμή, μέσα στα όρια. */
export function autoFontPx(maxWidthAtBase, avail, { base = FONT.base, min = FONT.min, max = FONT.max } = {}) {
  if (!(maxWidthAtBase > 0) || !(avail > 0)) return max;
  return Math.max(min, Math.min(max, Math.floor((base * avail) / maxWidthAtBase)));
}

/** Αυτόματο μέγεθος + διόρθωση του χρήστη (A− / A+). */
export const finalFontPx = (auto, adj = 0) => Math.max(FONT.floor, Math.min(FONT.ceil, auto + (adj || 0)));

const WS = /\s/;

/**
 * Πού επιτρέπεται να σπάσει μια γραμμή: [{ seg, at, chord }].
 * at = 0: ακριβώς πριν από το τμήμα seg (η συγχορδία του πάει στην επόμενη σειρά μαζί με τη συλλαβή της).
 * at > 0: μέσα στο κείμενο του τμήματος, στην αρχή λέξης (η συγχορδία μένει πάνω, με τη συλλαβή της).
 * Ποτέ στη μέση λέξης (π.χ. «λέ[Am]ξη»).
 */
export function breakCandidates(segs, kind) {
  const out = [];
  segs.forEach((s, i) => {
    if (i > 0) {
      const prev = segs[i - 1].text;
      const ok = kind === 'co' || prev === '' || s.text === '' || WS.test(prev.at(-1)) || WS.test(s.text[0]);
      if (ok) out.push({ seg: i, at: 0, chord: s.chord !== null });
    }
    for (let k = 1; k < s.text.length; k++) {
      if (WS.test(s.text[k - 1]) && !WS.test(s.text[k])) out.push({ seg: i, at: k, chord: false });
    }
  });
  return out;
}

/** Τα τμήματα μιας σειράς από τη θέση from ως την to (null = αρχή / τέλος της γραμμής). */
export function sliceRow(segs, from, to) {
  const out = [];
  segs.forEach((s, i) => {
    let a = 0;
    let b = s.text.length;
    let { chord } = s;
    if (from) {
      if (i < from.seg) return;
      if (i === from.seg && from.at > 0) { a = from.at; chord = null; }
    }
    if (to) {
      if (i > to.seg || (i === to.seg && to.at === 0)) return;
      if (i === to.seg) b = to.at;
    }
    out.push({ chord, text: s.text.slice(a, b) });
  });
  if (to && out.length) {
    const l = out.length - 1;
    out[l] = { ...out[l], text: out[l].text.trimEnd() };
  }
  return out.filter((s) => s.chord !== null || s.text !== '');
}

export function splitRows(segs, cuts) {
  const marks = [null, ...cuts, null];
  const rows = [];
  for (let i = 0; i + 1 < marks.length; i++) {
    const r = sliceRow(segs, marks[i], marks[i + 1]);
    if (r.length) rows.push(r);
  }
  return rows;
}

/**
 * Πού θα σπάσει η γραμμή, ώστε κάθε σειρά να χωράει: η πρώτη στο firstLimit,
 * οι επόμενες (με εσοχή) στο restLimit. measure(segs) → πλάτος σειράς.
 * Αν ούτε μία λέξη δεν χωράει, σπάει στο πρώτο δυνατό σημείο (καλύτερα από το να κοπεί).
 */
export function chooseBreaks(segs, kind, measure, firstLimit, restLimit = firstLimit) {
  const cands = breakCandidates(segs, kind);
  const cuts = [];
  let from = null;
  let j0 = 0;
  while (j0 < cands.length) {
    const limit = cuts.length ? restLimit : firstLimit;
    if (measure(sliceRow(segs, from, null)) <= limit) break;
    const w = (j) => measure(sliceRow(segs, from, cands[j]));
    let lo = j0;
    let hi = cands.length - 1;
    let best = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (w(mid) <= limit) { best = mid; lo = mid + 1; } else hi = mid - 1;
    }
    let pick = best === -1 ? j0 : best;
    if (best !== -1 && !cands[best].chord) {
      for (let j = best - 1; j >= j0; j--) {
        if (!cands[j].chord) continue;
        if (w(j) >= PREFER_CHORD * limit) pick = j;
        break;
      }
    }
    cuts.push(cands[pick]);
    from = cands[pick];
    j0 = pick + 1;
  }
  return cuts;
}

/**
 * Προσαρμόζει ένα αποδοσμένο τραγούδι (renderLines(items)) στο πλάτος του box:
 * αυτόματο μέγεθος + adj, και σπάσιμο όσων γραμμών δεν χωράνε. Το box πρέπει να φαίνεται.
 */
export function fitSong(box, items, { adj = 0, base = FONT.base, min = FONT.min, max = FONT.max } = {}) {
  const lines = items.filter((it) => it.type === 'line');
  const els = [...box.querySelectorAll(':scope > .ln')];
  const cs = getComputedStyle(box);
  const avail = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const widths = () => els.map((el) => el.getBoundingClientRect().width);

  box.classList.add('measuring');
  box.style.fontSize = `${base}px`;
  const autoPx = autoFontPx(Math.max(0, ...widths()), avail, { base, min, max });
  const fontPx = finalFontPx(autoPx, adj);
  box.style.fontSize = `${fontPx}px`;
  const w = widths();

  const measurer = document.createElement('div');
  box.append(measurer);
  const restLimit = avail - INDENT_EM * fontPx;
  let wrapped = 0;
  els.forEach((el, i) => {
    const line = lines[i];
    if (!line || w[i] <= avail + 0.5) return;
    measurer.className = `${lineClass(line.kind)} measure`;
    const measure = (row) => {
      measurer.innerHTML = rowHTML(line.kind, row);
      return measurer.getBoundingClientRect().width;
    };
    const cuts = chooseBreaks(line.segs, line.kind, measure, avail, restLimit);
    if (!cuts.length) {
      el.classList.add('force'); // μία μόνο τεράστια λέξη: αναδιπλώνεται όπως όπως, χωρίς να κοπεί
      return;
    }
    el.classList.add('wrap');
    el.innerHTML = splitRows(line.segs, cuts)
      .map((row, k) => {
        const over = measure(row) > (k ? restLimit : avail) + 0.5;
        // Συνέχεια χωρίς καμία συγχορδία: μόνο ο στίχος, χωρίς άδεια γραμμή συγχορδιών από πάνω.
        const kind = line.kind === 'ch' && row.every((s) => s.chord === null) ? 'ly' : line.kind;
        return `<div class="lrow${k ? ' cont' : ''}${over ? ' force' : ''}">${rowHTML(kind, row)}</div>`;
      })
      .join('');
    wrapped++;
  });
  measurer.remove();
  box.classList.remove('measuring');
  return { fontPx, autoPx, wrapped, avail };
}
