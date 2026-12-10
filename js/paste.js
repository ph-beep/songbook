// Επικόλληση ενός τραγουδιού από site: καθάρισμα θορύβου χωρίς να αλλάξει η στοίχιση των συγχορδιών.
// Κρατά τις στήλες ακριβώς: NBSP → κενό, tabs → στήλες ανά 8, τα αρχικά κενά μένουν, σβήνονται μόνο τα τελικά.

import { classifyLine, detectFormat, importText } from './importer.js';
import { normalizeText, titleKey } from './text.js';
import { parseChord, tokenToLatin, transposeChordText, transposeKey } from './chords.js';
import { isDirective, parseDirective } from './chordpro.js';

const ODD_SPACES = /[  -   　]/g;
const INVISIBLE = /[​-‍⁠﻿­]/g;

function expandTabs(s, size = 8) {
  if (!s.includes('\t')) return s;
  let out = '';
  for (const ch of s) out += ch === '\t' ? ' '.repeat(size - (out.length % size)) : ch;
  return out;
}

/** Ίδιες στήλες με το πρωτότυπο, χωρίς αόρατους χαρακτήρες και τελικά κενά. */
export function normalizeLines(text) {
  return String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .normalize('NFC')
    .split('\n')
    .map((l) => expandTabs(l.replace(INVISIBLE, '').replace(ODD_SPACES, ' ')).trimEnd());
}

// ---------- Μεταδεδομένα του site ----------

const CREDIT_WORDS = new Set([
  'στιχοι', 'στιχουργοσ', 'στιχουργια', 'μουσικη', 'συνθεση', 'συνθετησ', 'ερμηνεια', 'ερμηνευτησ', 'ερμηνευτεσ',
  'πρωτη', 'εκτελεση', 'ενορχηστρωση', 'διαση', 'τραγουδι', 'τραγουδιστησ', 'καλλιτεχνησ', 'δισκοσ', 'αλμπουμ',
  'ετοσ', 'χρονια', 'κυκλοφορια', 'ρυθμοσ', 'κουρδισμα', 'lyrics', 'music', 'words', 'composer', 'composed',
  'written', 'by', 'artist', 'singer', 'album', 'year', 'tempo', 'bpm', 'tuning', 'και', 'and', 'του', 'τησ',
]);

// normalizeText κάνει το ς → σ, οπότε οι λέξεις εδώ γράφονται με σ.
const words = (s) => normalizeText(s).split(' ').filter(Boolean);

// «Συγχορδίες: Am G F C» (λίστα του site), όχι γραμμή του τραγουδιού.
const CHORDLIST_WORDS = new Set(['συγχορδιεσ', 'chords', 'used', 'που', 'χρησιμοποιουνται', 'χρησιμοποιουμενεσ']);
const CAPO_RE = /(?:capo|καποτ[άα]στο)[^\d\n]{0,14}(\d{1,2})/i;
const KEY_RE = /(?:τ[όο]νος|τονικ[όο]τητα|key|tonality)\s*[:：=]\s*(\S+)/i;

const keyFrom = (tok) => {
  const latin = tokenToLatin(String(tok || '').replace(/[,.;]+$/, ''));
  return parseChord(latin) ? latin : null;
};

/** Γραμμή του site με τόνο, capo, συντελεστές ή λίστα συγχορδιών. null αν δεν είναι τέτοια. */
function parseMeta(line) {
  const short = words(line).length <= 8;
  const capo = CAPO_RE.exec(line);
  const key = KEY_RE.exec(line);
  if (short && (capo || key)) return { capo: capo ? Number(capo[1]) : 0, key: key ? keyFrom(key[1]) : null };
  // «Capo» χωρίς αριθμό, π.χ. «Χωρίς capo».
  if (/^\s*(?:χωρ[ίι]ς\s+)?(?:capo|καποτ[άα]στο)/i.test(line) && words(line).length <= 4) return { capo: 0 };
  const m = /^\s*([^:：]{1,40})[:：]\s*(.*)$/.exec(line);
  if (!m) return null;
  const label = words(m[1]);
  if (!label.length) return null;
  if (label.every((w) => CREDIT_WORDS.has(w)) || label.every((w) => CHORDLIST_WORDS.has(w))) return { credit: true };
  return null;
}

// ---------- Θόρυβος του site ----------

// Φράσεις που σε σύντομη γραμμή σημαίνουν σίγουρα κείμενο του site.
const STRONG = [
  'συγχορδιεσ', 'chords', 'tabs', 'tablature', 'ταμπλατουρα', 'facebook', 'twitter', 'instagram', 'youtube',
  'tiktok', 'pinterest', 'cookies', 'cookie', 'transpose', 'autoscroll', 'auto scroll', 'μεταφορα τονου',
  'αλλαγη τονου', 'αυτοματη κυλιση', 'font size', 'μεγεθοσ γραμματων', 'μεγεθοσ γραμματοσειρασ', 'δειτε επισησ',
  'σχετικα τραγουδια', 'παρομοια τραγουδια', 'προσθηκη στα αγαπημενα', 'εκτυπωση', 'διαφημιση', 'advertisement',
  'sponsored', 'χορηγουμενο', 'πολιτικη απορρητου', 'οροι χρησησ', 'privacy policy', 'terms of use', 'log in',
  'login', 'sign in', 'sign up', 'στιχοι του τραγουδιου', 'στιχοι τραγουδιου', 'αναφορα λαθουσ', 'report error',
  'all rights reserved', 'copyright', 'κοινοποιηση', 'μοιρασου', 'share',
];
// Λέξεις που είναι θόρυβος μόνο όταν είναι όλη η γραμμή (π.χ. «Αρχική», «1.234 προβολές»).
const WEAK = new Set([
  'αρχικη', 'αρχικη σελιδα', 'συνδεση', 'εισοδοσ', 'εγγραφη', 'αποσυνδεση', 'αναζητηση', 'μενου', 'menu', 'home',
  'search', 'register', 'print', 'email', 'σχολια', 'σχολιο', 'comments', 'comment', 'βαθμολογια', 'rating',
  'προβολεσ', 'views', 'likes', 'like', 'επομενο', 'προηγουμενο', 'next', 'previous', 'αγαπημενα', 'favorites',
  'κατεβασε', 'download', 'pdf', 'video', 'βιντεο', 'ακουστε', 'play', 'επικοινωνια', 'contact', 'about', 'faq',
  'βοηθεια', 'help', 'κιθαρα', 'guitar', 'ukulele', 'πιανο', 'piano', 'μπουζουκι', 'καλλιτεχνεσ', 'τραγουδια',
  'δημοφιλη', 'νεα', 'top', 'απλοποιημενεσ', 'simplified', 'εμφανιση', 'αποκρυψη', 'show', 'hide', 'more', 'περισσοτερα',
  'κλεισιμο', 'close', 'ok', 'αποδοχη', 'accept', 'δημοσιευτηκε', 'posted', 'ενημερωθηκε', 'updated',
]);
const STRONG_RE = new RegExp(`(?:^| )(?:${STRONG.join('|')})(?: |$)`);

function isNoise(line) {
  if (/https?:\/\/|www\.|\S+@\S+\.\w|\b[\w-]+\.(?:gr|com|net|org|eu|info)\b|©/i.test(line)) return true;
  const n = normalizeText(line);
  if (!n || /^[\d ]+$/.test(n)) return true; // μόνο σύμβολα ή αριθμοί (★★★, », 1 2 3)
  const w = n.split(' ');
  if (w.length <= 8 && STRONG_RE.test(n)) return true;
  const bare = n.replace(/\d+/g, ' ').replace(/\s+/g, ' ').trim();
  if (WEAK.has(bare)) return true;
  // Μενού: πολλά κομμάτια χωρισμένα με | • · » ›
  const parts = line.split(/\s*[|•·»›]\s*/).filter((p) => p.trim());
  if (parts.length >= 3 && parts.every((p) => words(p).length <= 3)) return true;
  return false;
}

// ---------- Πού είναι το τραγούδι ----------

const lyricLike = (l) => l.kind === 'text' && words(l.text).length >= 3;

function classify(lines, title) {
  const meta = { key: null, capo: 0 };
  const out = lines.map((text) => {
    if (!text.trim()) return { text, kind: 'blank' };
    const m = parseMeta(text);
    if (m) {
      if (m.key && !meta.key) meta.key = m.key;
      if (m.capo && !meta.capo) meta.capo = m.capo;
      return { text, kind: 'meta', info: !m.credit }; // info: τόνος/capo, όχι θόρυβος
    }
    const c = classifyLine(text);
    if (c.type === 'chords' || c.type === 'instruction') return { text, kind: 'chords' };
    if (c.type === 'label' || c.type === 'directive') return { text, kind: 'label' };
    if (isNoise(text)) return { text, kind: 'noise' };
    return { text, kind: 'text' };
  });
  return { lines: out, meta, tkey: title ? titleKey(title) : '' };
}

/** Τμήματα ανάμεσα σε γραμμές θορύβου ή σε 3+ κενές γραμμές. */
function segments(lines) {
  const segs = [];
  let cur = null;
  let blanks = 0;
  let gap = 0; // πόσες γραμμές θορύβου πριν από αυτό το τμήμα
  const close = () => { if (cur) segs.push(cur); cur = null; };
  lines.forEach((l, i) => {
    if (l.kind === 'noise' || l.kind === 'meta') { close(); gap++; blanks = 0; return; }
    if (l.kind === 'blank') { if (++blanks >= 3) close(); return; }
    blanks = 0;
    if (!cur) { cur = { from: i, to: i, gap, chords: 0, score: 0 }; gap = 0; }
    cur.to = i;
    if (l.kind === 'chords') cur.chords++;
    if (lyricLike(l)) cur.score++;
  });
  close();
  return segs;
}

const isTitleLine = (l, tkey) => {
  if (!tkey) return false;
  const n = normalizeText(l.text);
  return n === tkey || (n.startsWith(tkey + ' ') && n.split(' ').length <= tkey.split(' ').length + 4);
};

/**
 * Καθαρίζει ό,τι αντιγράφηκε από site. Επιστρέφει { text, removed, key, capo }.
 * Το ChordPro (με [Am] μέσα στον στίχο) δεν πειράζεται, εκτός από τα κενά.
 */
export function cleanPastedSong(input, { title = '' } = {}) {
  const raw = normalizeLines(input);
  const nonBlank = raw.filter((l) => l.trim()).length;
  if (detectFormat(raw.join('\n')) === 'chordpro') {
    return { text: raw.join('\n').trim(), removed: 0, key: null, capo: 0, format: 'chordpro', titleGuess: '' };
  }
  const { lines, meta, tkey } = classify(raw, title);
  const segs = segments(lines);
  const keep = new Set();
  if (segs.length) {
    const chordSegs = segs.filter((s) => s.chords);
    let first;
    let last;
    if (chordSegs.length) {
      first = segs.indexOf(chordSegs[0]);
      last = segs.indexOf(chordSegs[chordSegs.length - 1]);
    } else {
      first = segs.reduce((b, s, i) => (s.score > segs[b].score ? i : b), 0);
      last = first;
      // Στίχοι μόνο: και προς τα πάνω, αν το προηγούμενο τμήμα μοιάζει με στίχο.
      while (first > 0 && segs[first].gap <= 2 && segs[first - 1].score >= 2) first--;
    }
    // Προς τα κάτω: στίχοι που συνεχίζουν μετά από λίγο θόρυβο (π.χ. διαφήμιση ανάμεσα σε στροφές).
    while (last < segs.length - 1 && segs[last + 1].gap <= 2 && segs[last + 1].score >= 2) last++;
    let from = segs[first].from;
    const to = segs[last].to;
    if (chordSegs.length) {
      // Ξεκινά από την πρώτη γραμμή συγχορδιών (ή ετικέτα όπως «Εισαγωγή» ακριβώς πάνω της).
      from = lines.findIndex((l, i) => i >= from && l.kind === 'chords');
      for (let j = from - 1; j >= segs[first].from; j--) {
        if (lines[j].kind === 'label') from = j;
        else if (lines[j].kind !== 'blank') break;
      }
    } else {
      // Στίχοι μόνο: πετά αρχικές γραμμές-τίτλους και σύντομες επικεφαλίδες (όνομα καλλιτέχνη κ.λπ.).
      while (from < to && (lines[from].kind === 'blank' || isTitleLine(lines[from], tkey)
        || (lines[from].kind === 'text' && !lyricLike(lines[from])))) from++;
    }
    for (let i = from; i <= to; i++) {
      if (lines[i].kind !== 'noise' && lines[i].kind !== 'meta') keep.add(i);
    }
    trimTail(lines, keep);
  }
  const out = [];
  for (const i of [...keep].sort((a, b) => a - b)) {
    if (lines[i].kind === 'blank') { if (out.length && out[out.length - 1] !== '') out.push(''); } else out.push(lines[i].text);
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  const kept = out.filter((l) => l.trim()).length;
  const info = lines.filter((l) => l.info).length;
  // Τίτλος από το site, αν δεν δόθηκε: η πρώτη σύντομη γραμμή κειμένου πριν από το τραγούδι, χωρίς « - Καλλιτέχνης».
  const firstKept = keep.size ? Math.min(...keep) : lines.length;
  const head = lines.slice(0, firstKept).find((l) => l.kind === 'text' && words(l.text).length <= 8);
  return {
    titleGuess: head ? head.text.split(/\s+[-–—|]\s+/)[0].trim() : '',
    text: out.join('\n'),
    removed: nonBlank - kept - info,
    key: meta.key,
    capo: meta.capo > 0 && meta.capo < 12 ? meta.capo : 0,
    format: 'plain',
  };
}

/** Πετά τελευταίο μπλοκ (μετά από κενή γραμμή) που έχει μόνο σύντομες γραμμές χωρίς συγχορδίες. */
function trimTail(lines, keep) {
  const idx = [...keep].sort((a, b) => a - b);
  let end = idx.length;
  while (end > 0 && lines[idx[end - 1]].kind === 'blank') end--;
  let start = end;
  while (start > 0 && lines[idx[start - 1]].kind !== 'blank') start--;
  if (start === 0) return; // ένα μόνο μπλοκ: δεν το πειράζουμε
  const block = idx.slice(start, end).map((i) => lines[i]);
  if (block.every((l) => l.kind === 'text' && words(l.text).length <= 2)) {
    for (const i of idx.slice(start)) keep.delete(i);
  }
}

// ---------- Capo → πραγματικός τόνος ----------

/** Μεταφέρει όλες τις συγχορδίες του τραγουδιού κατά shift ημιτόνια (για «Capo N»). */
export function shiftSong(song, shift) {
  if (!shift || !song.hasChords) return song;
  const key = song.key;
  const newKey = key ? transposeKey(key, shift) : null;
  const chordpro = song.chordpro
    .split('\n')
    .map((line) => {
      if (isDirective(line)) {
        const d = parseDirective(line);
        return d && d.name === 'key' && newKey ? `{key: ${newKey}}` : line;
      }
      return line.replace(/\[([^\]]*)\]/g, (_, c) => `[${transposeChordText(c, shift, key, 'latin')}]`);
    })
    .join('\n');
  return { ...song, key: newKey, chordpro };
}

/** Το καθαρισμένο κείμενο για το πεδίο: με τόνο/capo στην αρχή, ώστε νέα προεπισκόπηση να δίνει το ίδιο. */
export function cleanedFieldText(clean) {
  const head = [];
  if (clean.key) head.push(`Τόνος: ${clean.key}`);
  if (clean.capo) head.push(`Capo ${clean.capo}`);
  return [...head, ...(head.length ? [''] : []), clean.text].join('\n');
}

/** Καθάρισμα + εισαγωγή + capo. Επιστρέφει το αποτέλεσμα του importText και τι έγινε. */
export function importPastedSong(input, { title = '' } = {}) {
  const clean = cleanPastedSong(input, { title });
  const t = (title || '').trim() || clean.titleGuess;
  const result = importText(clean.text, { title: t, format: clean.format, key: clean.key });
  if (clean.capo) result.songs = result.songs.map((s) => shiftSong(s, clean.capo));
  return { ...result, clean };
}
