// Μηχανή συγχορδιών: ανάγνωση (λατινική και ελληνική σημειογραφία), transpose (τόνος live),
// σωστή γραφή δίεσης/ύφεσης για τον τόνο (πάντα, και στο transpose 0), εκτίμηση τόνου.
// Χωρίς εξαρτήσεις: τρέχει αυτούσιο στον browser και στο Node.

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
// Προτιμώμενη γραφή του ονόματος κάθε τόνου.
const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR_KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
const FLAT_MAJOR = new Set([1, 3, 5, 8, 10]); // Db Eb F Ab Bb
const FLAT_MINOR = new Set([0, 2, 3, 5, 7, 10]); // Cm Dm Ebm Fm Gm Bbm
// Απόσταση σε ημιτόνια από την τονική → βαθμίδα (0 = I ... 6 = VII).
// 1→b2, 3→b3, 6→#4, 8→b6, 10→b7: οι συνήθεις «δανεικές» συγχορδίες.
const STEP_BY_INTERVAL = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6];
const AWKWARD = new Set(['E#', 'B#', 'Cb', 'Fb']);

const LATIN_TO_GREEK = { C: 'Ντο', D: 'Ρε', E: 'Μι', F: 'Φα', G: 'Σολ', A: 'Λα', B: 'Σι' };
const GREEK_TO_LATIN = { ντο: 'C', ρε: 'D', μι: 'E', φα: 'F', σολ: 'G', λα: 'A', σι: 'B' };

const ACC = '[#b♯♭]';
// Αυστηρή γραμματική καταλήξεων, ώστε κολλημένες συγχορδίες (EmAm, D#Fsus2) να χωρίζουν σωστά.
const SUFFIX = '(?:[Mm]aj|min|dim|aug|sus|add|m|M|°|º|ø|\\+|6\\/9|\\d{1,2}|[#b♯♭](?:5|9|11|13))*';
const LATIN_CHORD = new RegExp(`([A-G])(${ACC})?(${SUFFIX})(?:\\/([A-G])(${ACC})?)?`, 'y');
const GREEK_ROOT = '(Ντο|ΝΤΟ|Ρε|ΡΕ|Μι|ΜΙ|Φα|ΦΑ|Σολ|ΣΟΛ|Λα|ΛΑ|Σι|ΣΙ)';
const GREEK_CHORD = new RegExp(
  `${GREEK_ROOT}(${ACC})?(-|m(?!aj))?(${SUFFIX})(?:\\/${GREEK_ROOT}(${ACC})?)?`,
  'y',
);
// Χαρακτήρες που επιτρέπονται γύρω από συγχορδίες μέσα σε ένα token: (Am  G)  (G)-F  Em...
const DECOR = /[()[\]\-–—.,:;|*~!?…'"/\\]/;

const mod12 = (n) => ((n % 12) + 12) % 12;
const normAcc = (a) => (a === '♯' ? '#' : a === '♭' ? 'b' : a || '');
const pcOf = (letter, acc) => mod12(LETTER_PC[letter] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0));

function makeChord(letter, acc, suffix, bassLetter, bassAcc, notation) {
  const a = normAcc(acc);
  const ba = normAcc(bassAcc);
  return {
    root: letter + a,
    rootPc: pcOf(letter, a),
    suffix: suffix || '',
    bass: bassLetter ? bassLetter + ba : null,
    bassPc: bassLetter ? pcOf(bassLetter, ba) : null,
    notation,
  };
}

function matchChordAt(s, i) {
  LATIN_CHORD.lastIndex = i;
  let m = LATIN_CHORD.exec(s);
  if (m) return { length: m[0].length, chord: makeChord(m[1], m[2], m[3], m[4], m[5], 'latin') };
  GREEK_CHORD.lastIndex = i;
  m = GREEK_CHORD.exec(s);
  if (m) {
    const root = GREEK_TO_LATIN[m[1].toLowerCase()];
    const bass = m[5] ? GREEK_TO_LATIN[m[5].toLowerCase()] : null;
    const suffix = (m[3] ? 'm' : '') + (m[4] || '');
    return { length: m[0].length, chord: makeChord(root, m[2], suffix, bass, m[6], 'greek') };
  }
  return null;
}

/**
 * Αναλύει ένα token. Επιστρέφει null αν δεν είναι (μόνο) συγχορδίες με διακοσμητικά.
 * parts: εναλλαγή κειμένου-διακόσμησης (string) και συγχορδιών (object).
 */
export function scanToken(tok) {
  const parts = [];
  const chords = [];
  let decor = '';
  let i = 0;
  while (i < tok.length) {
    const m = matchChordAt(tok, i);
    if (m) {
      if (decor) parts.push(decor);
      decor = '';
      parts.push(m.chord);
      chords.push(m.chord);
      i += m.length;
    } else if (DECOR.test(tok[i])) {
      decor += tok[i];
      i += 1;
    } else {
      return null;
    }
  }
  if (decor) parts.push(decor);
  return chords.length ? { parts, chords } : null;
}

/** Ακριβώς μία συγχορδία, χωρίς διακοσμητικά. */
export function parseChord(str) {
  const t = scanToken(String(str ?? '').trim());
  return t && t.parts.length === 1 ? t.chords[0] : null;
}

export function chordToString(ch) {
  return ch.root + ch.suffix + (ch.bass ? '/' + ch.bass : '');
}

/** Ξαναγράφει ένα token σε λατινική σημειογραφία, χωρίς transpose (Λα- → Am, ♯ → #). */
export function tokenToLatin(tok) {
  const t = scanToken(tok);
  if (!t) return tok;
  return t.parts.map((p) => (typeof p === 'string' ? p : chordToString(p))).join('');
}

export function chordQuality(ch) {
  const s = ch.suffix;
  if (/^(dim|°|º|ø)/.test(s) || /^m7b5/.test(s)) return 'dim';
  if (/^(m(?!aj)|min)/.test(s)) return 'min';
  return 'maj';
}

// ---------- Τόνοι ----------

function toKeyObj(key) {
  if (!key) return null;
  if (typeof key === 'object') return key;
  const ch = parseChord(key);
  return ch ? { pc: ch.rootPc, minor: chordQuality(ch) === 'min' } : null;
}

/** "A#m" → "Bbm", "Λα-" → "Am". null αν δεν αναγνωρίζεται. */
export function keyName(key) {
  const k = toKeyObj(key);
  if (!k) return null;
  return k.minor ? MINOR_KEYS[k.pc] + 'm' : MAJOR_KEYS[k.pc];
}

export function transposeKey(key, semitones) {
  const k = toKeyObj(key);
  return k ? keyName({ pc: mod12(k.pc + semitones), minor: k.minor }) : null;
}

const usesFlats = (k) => (k.minor ? FLAT_MINOR : FLAT_MAJOR).has(k.pc);

/** Όνομα νότας (pitch class) γραμμένο σωστά για τον τόνο. */
export function spellPitch(pc, key) {
  const k = toKeyObj(keyName(key));
  if (!k) return SHARP_NAMES[mod12(pc)];
  const tonicLetter = keyName(k)[0];
  const step = STEP_BY_INTERVAL[mod12(pc - k.pc)];
  const letter = LETTERS[(LETTERS.indexOf(tonicLetter) + step) % 7];
  const diff = mod12(pc - LETTER_PC[letter]);
  const name = diff === 0 ? letter : diff === 1 ? letter + '#' : diff === 11 ? letter + 'b' : null;
  if (name && !AWKWARD.has(name)) return name;
  return (usesFlats(k) ? FLAT_NAMES : SHARP_NAMES)[mod12(pc)];
}

function toGreek(name) {
  return LATIN_TO_GREEK[name[0]] + name.slice(1);
}

function greekSuffix(suffix) {
  if (suffix.startsWith('min')) return '-' + suffix.slice(3);
  if (/^m(?!aj)/.test(suffix)) return '-' + suffix.slice(1);
  return suffix;
}

/**
 * Γράφει μια συγχορδία μετατοπισμένη κατά `shift` ημιτόνια.
 * `songKey`: ο αρχικός τόνος του τραγουδιού. Ο τόνος-στόχος (songKey + shift) καθορίζει
 * δίεσεις ή υφέσεις, και στο shift 0. Χωρίς τόνο: στο 0 μένει όπως γράφτηκε.
 */
export function transposeChord(ch, shift = 0, songKey = null, notation = 'latin') {
  const target = songKey ? transposeKey(songKey, shift) : null;
  const name = (pc, original) => {
    if (target) return spellPitch(mod12(pc + shift), target);
    if (shift === 0) return original;
    return (original.includes('b') ? FLAT_NAMES : SHARP_NAMES)[mod12(pc + shift)];
  };
  const root = name(ch.rootPc, ch.root);
  const bass = ch.bass ? name(ch.bassPc, ch.bass) : null;
  if (notation === 'greek') {
    return toGreek(root) + greekSuffix(ch.suffix) + (bass ? '/' + toGreek(bass) : '');
  }
  return root + ch.suffix + (bass ? '/' + bass : '');
}

/** Transpose σε token με διακοσμητικά ή κολλημένες συγχορδίες· ό,τι δεν αναγνωρίζεται μένει ως έχει. */
export function transposeChordText(tok, shift = 0, songKey = null, notation = 'latin') {
  const t = scanToken(tok);
  if (!t) return tok;
  return t.parts
    .map((p) => (typeof p === 'string' ? p : transposeChord(p, shift, songKey, notation)))
    .join('');
}

/** Τόνος live: αρχικός και τρέχων τόνος (χωρίς capo). */
export function liveKeys(songKey, transpose = 0) {
  return {
    original: keyName(songKey),
    current: transposeKey(songKey, transpose),
    shift: transpose,
  };
}

// ---------- Εκτίμηση τόνου ----------

const MAJOR_TRIADS = [[0, 'maj'], [2, 'min'], [4, 'min'], [5, 'maj'], [7, 'maj'], [9, 'min'], [11, 'dim']];
const MINOR_TRIADS = [[0, 'min'], [2, 'dim'], [3, 'maj'], [5, 'min'], [7, 'min'], [7, 'maj'], [8, 'maj'], [10, 'maj']];

/**
 * Εκτιμά τον τόνο από τη σειρά των συγχορδιών: διατονικές συγχορδίες,
 * με έξτρα βάρος στην τονική και στην πρώτη/τελευταία συγχορδία.
 */
export function inferKey(chords) {
  if (!chords || !chords.length) return null;
  const q = chords.map((c) => ({ pc: c.rootPc, q: chordQuality(c) }));
  let best = null;
  for (let pc = 0; pc < 12; pc++) {
    for (const minor of [false, true]) {
      const triads = minor ? MINOR_TRIADS : MAJOR_TRIADS;
      const tonicQ = minor ? 'min' : 'maj';
      const isTonic = (c) => c.pc === pc && c.q === tonicQ;
      let score = 0;
      for (const c of q) {
        const iv = mod12(c.pc - pc);
        if (triads.some(([d, t]) => d === iv && t === c.q)) score += 1;
        if (isTonic(c)) score += 1;
      }
      if (isTonic(q[0])) score += 3;
      if (isTonic(q[q.length - 1])) score += 3;
      if (!best || score > best.score) best = { score, key: { pc, minor } };
    }
  }
  return keyName(best.key);
}
