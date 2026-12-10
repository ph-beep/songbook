// Importer: Google Doc (Markdown), επικόλληση «συγχορδίες πάνω από στίχο», έτοιμο ChordPro.
// Παράγει τραγούδια σε ChordPro και αναφορά μόνο με αριθμούς/τίτλους (ποτέ στίχους).

import { normalizeText, titleKey, hasGreek } from './text.js';
import { scanToken, parseChord, chordToString, tokenToLatin, keyName, inferKey } from './chords.js';
import * as cp from './chordpro.js';

const UNTITLED = 'Χωρίς τίτλο';

const LABEL_WORDS = new Set([
  'intro', 'outro', 'verse', 'chorus', 'prechorus', 'bridge', 'solo', 'interlude', 'instrumental',
  'coda', 'ending', 'riff', 'refrain', 'break',
  'εισαγωγη', 'ρεφρεν', 'κουπλε', 'στροφη', 'γεφυρα', 'σολο', 'οργανικο', 'τελοσ', 'φιναλε',
]);
const labelKey = (tok) => normalizeText(tok).replace(/\s+/g, '');

const REPEAT_RE = /^[([]?(?:[xX×](\d{1,2})|(\d{1,2})[xX×])[)\]]?$/;
const NEUTRAL_RE = /^(?:[[\]|/\-–—:.%]+|N\.?C\.?|\|\|:|:\|\|)$/;
const HEADING = /^\s{0,3}#{1,6}\s+(.*)$/;
const BOLD_LINE = /^\s*(\*\*|__)(?!\s)(.+?)(?<!\s)\1\s*$/;

// ---------- Καθαρισμός γραμμών ----------

const stripEmphasis = (s) => s.replace(/(?<!\\)(\*\*|__)/g, '');
const unescapeMd = (s) => s.replace(/\\([\\`*_{}[\]()#+\-.!|~<>"'=^])/g, '$1');

function expandTabs(s, size = 8) {
  if (!s.includes('\t')) return s;
  let out = '';
  for (const ch of s) out += ch === '\t' ? ' '.repeat(size - (out.length % size)) : ch;
  return out;
}

const cleanInline = (s) => unescapeMd(stripEmphasis(s)).trim();
// Το `\` του Markdown αφαιρείται ΠΡΙΝ μετρηθούν στήλες, αλλιώς μετακινούνται οι συγχορδίες.
const cleanMdLine = (raw) => expandTabs(unescapeMd(stripEmphasis(raw))).replace(/\s+$/, '');
const cleanPlainLine = (raw) => expandTabs(raw).replace(/\s+$/, '');

// ---------- Ταξινόμηση tokens και γραμμών ----------

function classifyToken(text, prevKind) {
  const rep = REPEAT_RE.exec(text);
  if (rep) return { kind: 'repeat', n: Number(rep[1] || rep[2]) };
  if (NEUTRAL_RE.test(text)) return { kind: 'neutral' };
  if (LABEL_WORDS.has(labelKey(text))) return { kind: 'label' };
  if (prevKind === 'label' && /^\d{1,2}[:)\]]*$/.test(text)) return { kind: 'label' };
  const scan = scanToken(text);
  if (scan) return { kind: 'chord', scan };
  return { kind: 'unknown' };
}

const labelText = (toks) =>
  toks.filter((t) => t.kind === 'label').map((t) => t.text).join(' ').replace(/[()[\]:]/g, '').trim();

export function classifyLine(text, bold = false) {
  if (!text.trim()) return { type: 'blank' };
  if (cp.isDirective(text)) return { type: 'directive', text: text.trim() };
  const toks = [];
  let prev = null;
  for (const m of text.matchAll(/\S+/g)) {
    const c = classifyToken(m[0], prev);
    toks.push({ text: m[0], col: m.index, ...c });
    prev = c.kind;
  }
  const count = (k) => toks.filter((t) => t.kind === k).length;
  const chords = count('chord');
  const unknown = count('unknown');
  const labels = count('label');
  if (!chords && labels && !unknown) return { type: 'label', label: labelText(toks) };
  // Γραμμή συγχορδιών: τουλάχιστον μία συγχορδία και το πολύ μισά άγνωστα tokens.
  if (chords && unknown * 2 <= chords) {
    return {
      type: 'chords',
      toks,
      label: labels ? labelText(toks) : null,
      repeat: toks.find((t) => t.kind === 'repeat')?.n ?? null,
    };
  }
  // Οδηγία με συγχορδίες μέσα σε κείμενο (π.χ. bold γραμμή «Dm C G … Am»).
  if (chords >= 2 && (bold || hasGreek(text))) return { type: 'instruction', toks };
  return { type: 'text', text };
}

const safe = (s) => s.replace(/\[/g, '(').replace(/\]/g, ')');
const chordTokenText = (scan) =>
  safe(scan.parts.map((p) => (typeof p === 'string' ? p : chordToString(p))).join(''));

function chordItems(toks, stats) {
  const items = [];
  for (const t of toks) {
    if (t.kind === 'chord') {
      const { parts, chords } = t.scan;
      if (parts.length > 1) stats.unusual.push(t.text);
      const glued = chords.length > 1 && parts.length === chords.length;
      if (glued) for (const ch of chords) items.push({ col: t.col, text: chordToString(ch) });
      else items.push({ col: t.col, text: chordTokenText(t.scan) });
    } else if (t.kind === 'unknown') {
      stats.unknown.push(t.text);
      items.push({ col: t.col, text: safe(t.text) });
    } else if (t.kind === 'neutral' && !/^[[\]]+$/.test(t.text)) {
      items.push({ col: t.col, text: safe(t.text) });
    }
  }
  return items;
}

/** Βάζει τις συγχορδίες μέσα στον στίχο, στη στήλη όπου ήταν γραμμένες. */
export function placeChords(items, lyric) {
  if (!items.length) return lyric;
  const maxCol = Math.max(...items.map((i) => i.col));
  let s = lyric.length < maxCol ? lyric.padEnd(maxCol, ' ') : lyric;
  for (let k = items.length - 1; k >= 0; k--) {
    const { col, text } = items[k];
    s = s.slice(0, col) + `[${text}]` + s.slice(col);
  }
  return s.replace(/\s+$/, '');
}

const renderInstruction = (toks) =>
  toks.map((t) => (t.kind === 'chord' ? `[${chordTokenText(t.scan)}]` : t.text)).join(' ');

function buildBody(entries, stats) {
  const cls = entries.map((e) => classifyLine(e.text, e.bold));
  const out = [];
  const push = (line) => {
    if (line === '' && (!out.length || out[out.length - 1] === '')) return;
    out.push(line);
  };
  for (let i = 0; i < cls.length; i++) {
    const c = cls[i];
    if (c.type === 'blank') push('');
    else if (c.type === 'directive') push(c.text);
    else if (c.type === 'label') { push(`{c: ${c.label}}`); stats.labels++; }
    else if (c.type === 'instruction') { push(renderInstruction(c.toks)); stats.instructions++; }
    else if (c.type === 'text') { push(c.text); stats.lyrics++; }
    else if (c.type === 'chords') {
      if (c.label) { push(`{c: ${c.label}}`); stats.labels++; }
      const items = chordItems(c.toks, stats);
      const next = cls[i + 1];
      if (next && next.type === 'text') {
        push(placeChords(items, next.text));
        stats.chordWithLyrics++;
        stats.lyrics++;
        i++;
      } else {
        push(placeChords(items, '').trimStart());
        stats.chordOnly++;
      }
      if (c.repeat) { push(`{c: x${c.repeat}}`); stats.repeats++; }
    }
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  return out;
}

// ---------- Μορφές εισόδου ----------

export function detectFormat(text) {
  const lines = text.split('\n');
  if (lines.some((l) => /^\s*\{\s*(title|t|new_song|ns|start_of_chorus|soc)\s*[:}]/i.test(l))) return 'chordpro';
  const inline = lines.filter((l) => /\[[^\]\s]{1,12}\]\s*\p{L}/u.test(l) && !/^\s*\[[^\]]*\]\s*$/.test(l));
  if (inline.length >= 2) return 'chordpro';
  if (lines.some((l) => HEADING.test(l))) return 'markdown';
  return 'plain';
}

function parseHeading(text) {
  const toks = text.split(/\s+/).filter(Boolean);
  const chords = [];
  while (toks.length > 1 && parseChord(toks[toks.length - 1])) chords.unshift(toks.pop());
  return { title: toks.join(' '), chords };
}

function isTitleCandidate(inner) {
  const words = inner.split(/\s+/).filter(Boolean);
  if (!words.length || words.length > 8 || inner.length > 60) return false;
  const chordWords = words.filter((w) => scanToken(w)).length;
  if (chordWords >= 2 || (chordWords === 1 && words.length <= 2)) return false;
  if (words.every((w) => LABEL_WORDS.has(labelKey(w)) || /^\d+$/.test(w))) return false;
  return true;
}

const hasContent = (body) => body.some((e) => e.text.trim());
const endsBlank = (body) => !body.length || !body[body.length - 1].text.trim();

function parseMarkdown(text, report) {
  const sections = [];
  let cur = null;
  let parentTitle = null;
  const raws = text.split('\n');
  const blankAfter = (idx) => idx + 1 >= raws.length || !raws[idx + 1].trim();
  raws.forEach((raw, idx) => {
    const line = idx + 1;
    const h = HEADING.exec(raw);
    if (h) {
      const { title, chords } = parseHeading(cleanInline(h[1]));
      cur = { title: title || UNTITLED, headingChords: chords, line, entries: [] };
      parentTitle = cur.title;
      report.sections++;
      sections.push(cur);
      return;
    }
    const b = BOLD_LINE.exec(raw);
    const inner = b ? cleanInline(b[2]) : null;
    // Κανόνας: γραμμή ολόκληρη σε bold, χωρίς συγχορδίες, με κενή γραμμή πριν ή μετά,
    // μέσα σε ενότητα που έχει ήδη περιεχόμενο → νέο τραγούδι.
    if (cur && inner && isTitleCandidate(inner) && hasContent(cur.entries)
      && (endsBlank(cur.entries) || blankAfter(idx))) {
      report.boldSplits.push({ inside: parentTitle, line, title: inner });
      cur = { title: inner, headingChords: [], line, entries: [], splitFrom: parentTitle };
      sections.push(cur);
      return;
    }
    const entry = { text: cleanMdLine(raw), bold: Boolean(b), line };
    if (cur) cur.entries.push(entry);
    else if (entry.text.trim()) report.preambleLines++;
  });
  return sections;
}

function parsePlain(text, title) {
  const entries = text.split('\n').map((raw, i) => ({ text: cleanPlainLine(raw), bold: false, line: i + 1 }));
  let t = title && title.trim() ? title.trim() : null;
  const firstIdx = () => entries.findIndex((e) => e.text.trim());
  if (!t) {
    const i = firstIdx();
    if (i >= 0 && classifyLine(entries[i].text).type === 'text') {
      t = entries[i].text.trim();
      entries.splice(i, 1);
    }
  }
  const headingChords = [];
  const k = firstIdx();
  const km = k >= 0 ? /^\s*(?:key|τόνος|τονος)\s*[:=]?\s*(\S+)\s*$/i.exec(entries[k].text) : null;
  if (km && parseChord(km[1])) {
    headingChords.push(km[1]);
    entries.splice(k, 1);
  }
  return [{ title: t || UNTITLED, headingChords, line: 1, entries }];
}

// ---------- Συναρμολόγηση ----------

function finishSong({ title, key, body, origin }) {
  const chords = cp.chordsOf(body);
  let k = key ? keyName(key) : null;
  let keySource = k ? 'heading' : null;
  if (!k && chords.length) {
    k = inferKey(chords);
    keySource = 'inferred';
  }
  return {
    title,
    titleKey: titleKey(title),
    key: k,
    keySource,
    chordpro: cp.buildChordPro({ title, key: k, lines: body }),
    firstLine: cp.firstLyricLine(body),
    hasChords: chords.length > 0,
    origin,
    _body: body,
  };
}

function chordProStats(body, stats) {
  for (const line of body) {
    const d = cp.parseDirective(line);
    if (d) {
      if (d.name === 'c' || d.name === 'comment') {
        if (/^x\d+$/i.test(d.value)) stats.repeats++;
        else stats.labels++;
      }
      continue;
    }
    const chords = [...line.matchAll(/\[([^\]]*)\]/g)].map((m) => m[1]);
    const hasText = /\p{L}/u.test(cp.stripChords(line));
    if (chords.length && hasText) { stats.chordWithLyrics++; stats.lyrics++; }
    else if (chords.length) stats.chordOnly++;
    else if (hasText) stats.lyrics++;
    for (const c of chords) {
      const scan = scanToken(c);
      if (!scan && !NEUTRAL_RE.test(c)) stats.unknown.push(c);
      else if (scan && scan.parts.length > 1) stats.unusual.push(c);
    }
  }
}

function dedupe(songs, report) {
  const groups = new Map();
  const out = [];
  const content = (s) => `${s.key}\n${s._body.join('\n')}`;
  for (const s of songs) {
    const group = groups.get(s.titleKey);
    if (!group) {
      groups.set(s.titleKey, [s]);
      out.push(s);
      continue;
    }
    const same = group.find((g) => content(g) === content(s));
    if (same) {
      report.duplicatesRemoved.push({ title: s.title, line: s.origin.line, keptLine: same.origin.line });
      continue;
    }
    group.push(s);
    const renamed = `${s.title} (${group.length})`;
    report.sameTitleDifferent.push({ title: s.title, line: s.origin.line, firstLine: group[0].origin.line, renamedTo: renamed });
    const keySource = s.keySource;
    Object.assign(s, finishSong({ title: renamed, key: s.key, body: s._body, origin: s.origin }), { keySource });
    out.push(s);
  }
  return out;
}

const newStats = () => ({
  chordWithLyrics: 0, chordOnly: 0, lyrics: 0, labels: 0, repeats: 0, instructions: 0, unknown: [], unusual: [],
});

/**
 * Εισαγωγή κειμένου. opts.format: 'markdown' | 'plain' | 'chordpro' (αλλιώς αυτόματη αναγνώριση).
 * opts.title: τίτλος για επικόλληση ενός τραγουδιού.
 * opts.key: τόνος που δόθηκε απ'έξω (π.χ. «Τόνος: Am» του site), αν το κείμενο δεν ορίζει δικό του.
 * Επιστρέφει { format, songs, report }. Τα songs δεν έχουν ακόμη id/transpose (βλ. library.js).
 */
export function importText(input, opts = {}) {
  const text = String(input ?? '').replace(/\r\n?/g, '\n').normalize('NFC').replace(/ /g, ' ');
  const format = opts.format || detectFormat(text);
  const givenKey = opts.key && parseChord(opts.key) ? opts.key : null; // π.χ. «Τόνος: Am» από site
  const report = {
    format, sections: 0, preambleLines: 0, boldSplits: [], duplicatesRemoved: [], sameTitleDifferent: [],
  };
  const stats = newStats();
  let songs;
  if (format === 'chordpro') {
    songs = cp.parseChordPro(text).map((s, i) => {
      chordProStats(s.lines, stats);
      report.sections++;
      return finishSong({ title: s.title || opts.title || UNTITLED, key: s.key || givenKey, body: s.lines, origin: { index: i + 1 } });
    });
  } else {
    const sections = format === 'markdown' ? parseMarkdown(text, report) : parsePlain(text, opts.title);
    if (format !== 'markdown') report.sections = sections.length;
    songs = sections.map((sec) => {
      const body = buildBody(sec.entries, stats);
      const key = sec.headingChords.length === 1 ? sec.headingChords[0] : (sec.headingChords.length ? null : givenKey);
      if (sec.headingChords.length > 1) body.unshift(sec.headingChords.map((c) => `[${tokenToLatin(c)}]`).join(' '));
      const origin = { line: sec.line, ...(sec.splitFrom ? { splitFrom: sec.splitFrom } : {}) };
      return finishSong({ title: sec.title, key, body, origin });
    });
  }
  songs = dedupe(songs, report);
  for (const s of songs) delete s._body;

  const uniq = (a) => [...new Set(a)];
  Object.assign(report, {
    songs: songs.length,
    withoutChords: songs.filter((s) => !s.hasChords).length,
    keys: {
      heading: songs.filter((s) => s.keySource === 'heading').length,
      inferred: songs.filter((s) => s.keySource === 'inferred').length,
      none: songs.filter((s) => !s.key).length,
    },
    lines: {
      chords: stats.chordWithLyrics + stats.chordOnly,
      chordWithLyrics: stats.chordWithLyrics,
      chordOnly: stats.chordOnly,
      lyrics: stats.lyrics,
      labels: stats.labels,
      repeats: stats.repeats,
      instructions: stats.instructions,
    },
    unusualTokens: { count: stats.unusual.length, distinct: uniq(stats.unusual) },
    unknownTokens: { count: stats.unknown.length, distinct: uniq(stats.unknown) },
  });
  return { format, songs, report };
}
