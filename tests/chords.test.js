import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseChord, scanToken, chordToString, tokenToLatin, chordQuality,
  transposeChord, transposeChordText, keyName, transposeKey, spellPitch, liveKeys, inferKey,
} from '../js/chords.js';

const t = (chord, shift, key, notation) => transposeChord(parseChord(chord), shift, key, notation);

test('ανάγνωση συνηθισμένων συγχορδιών', () => {
  for (const s of ['Am', 'F#7', 'Bbmaj7', 'Asus2', 'D/F#', 'Cadd9', 'Bm7b5', 'Edim', 'Fmaj7', 'Cm7',
    'F#m', 'Gm', 'C', 'E7sus4', 'A13', 'Fsus2', 'C6/9', 'G7b9']) {
    const ch = parseChord(s);
    assert.ok(ch, s);
    assert.equal(chordToString(ch), s);
  }
});

test('λέξεις δεν αναγνωρίζονται ως συγχορδίες', () => {
  for (const s of ['Hola', 'Each', 'Bad', 'Ebony', 'x2', 'Intro', 'λέξη', 'Μια', 'Λαβύρινθος', 'Σόλο']) {
    assert.equal(scanToken(s), null, s);
  }
});

test('ποιότητα συγχορδίας', () => {
  assert.equal(chordQuality(parseChord('Am7')), 'min');
  assert.equal(chordQuality(parseChord('Amaj7')), 'maj');
  assert.equal(chordQuality(parseChord('Bm7b5')), 'dim');
  assert.equal(chordQuality(parseChord('C#dim')), 'dim');
  assert.equal(chordQuality(parseChord('Gsus4')), 'maj');
});

test('κολλημένες συγχορδίες χωρίζουν σωστά', () => {
  assert.deepEqual(scanToken('EmAm').chords.map(chordToString), ['Em', 'Am']);
  assert.deepEqual(scanToken('D#Fsus2').chords.map(chordToString), ['D#', 'Fsus2']);
});

test('ασυνήθιστα tokens: transpose μόνο στο κομμάτι-συγχορδία', () => {
  assert.equal(transposeChordText('(G)-F', 2, 'C'), '(A)-G');
  assert.equal(transposeChordText('Em...', 2, 'Em'), 'F#m...');
  assert.equal(transposeChordText('(Am', 2, 'Am'), '(Bm');
  assert.equal(transposeChordText('G)', 2, 'C'), 'A)');
  assert.equal(transposeChordText('D#Fsus2', 0, 'Cm'), 'EbFsus2');
  assert.equal(transposeChordText('άγνωστο', 3, 'C'), 'άγνωστο');
});

test('δίεσεις/υφέσεις σωστά για τον τόνο, και στο transpose 0', () => {
  assert.equal(t('A#', 0, 'Dm'), 'Bb');
  assert.equal(t('A#', 0, 'F'), 'Bb');
  assert.equal(t('A#', 0, 'C'), 'Bb');
  assert.equal(t('D#', 0, 'Em'), 'D#');
  assert.equal(t('Ab', 0, 'E'), 'G#');
  assert.equal(t('Ab', 0, 'Am'), 'G#');
  assert.equal(t('D#', 0, 'Cm'), 'Eb');
  assert.equal(t('F#7', 0, 'Bm'), 'F#7');
  assert.equal(t('A#m7', 0, 'Dm'), 'Bbm7');
  assert.equal(t('D/F#', 0, 'D'), 'D/F#');
  // ποτέ E#, B#, Cb, Fb
  assert.equal(spellPitch(5, 'F#'), 'F');
  assert.equal(spellPitch(11, 'Ebm'), 'B');
});

test('transpose ±ημιτόνια', () => {
  assert.equal(t('Am', 2, 'Am'), 'Bm');
  assert.equal(t('C', 1, 'C'), 'Db');
  assert.equal(t('D/F#', 1, 'D'), 'Eb/G');
  assert.equal(t('G', -1, 'G'), 'F#');
  assert.equal(t('Am', 12, 'Am'), 'Am');
  assert.equal(t('Am', -14, 'Am'), 'Gm');
  assert.equal(t('E7', 1, 'Am'), 'F7');
  assert.equal(t('Dm', 3, 'Dm'), 'Fm');
});

test('χωρίς τόνο: στο 0 μένει όπως γράφτηκε, αλλιώς ακολουθεί το αρχικό σύμβολο', () => {
  assert.equal(t('A#', 0, null), 'A#');
  assert.equal(t('Bb', 1, null), 'B');
  assert.equal(t('C', 1, null), 'C#');
  assert.equal(t('Ab', 2, null), 'Bb');
});

test('ονόματα τόνων', () => {
  assert.equal(keyName('A#m'), 'Bbm');
  assert.equal(keyName('Λα-'), 'Am');
  assert.equal(keyName('Gb'), 'F#');
  assert.equal(keyName('D#m'), 'Ebm');
  assert.equal(keyName('Am7'), 'Am');
  assert.equal(keyName('κάτι'), null);
  assert.equal(transposeKey('Dm', 1), 'Ebm');
  assert.equal(transposeKey('Em', -2), 'Dm');
  assert.equal(transposeKey('A', 3), 'C');
});

test('τόνος live: αρχικός και τρέχων', () => {
  assert.deepEqual(liveKeys('G', 0), { original: 'G', current: 'G', shift: 0 });
  assert.deepEqual(liveKeys('Am', 2), { original: 'Am', current: 'Bm', shift: 2 });
  assert.deepEqual(liveKeys('A#m', -1), { original: 'Bbm', current: 'Am', shift: -1 });
});

test('ελληνική σημειογραφία → λατινική', () => {
  const cases = {
    'Λα-': 'Am', 'Ρε7': 'D7', 'Σολ-7': 'Gm7', 'Φα#': 'F#', 'Σιb': 'Bb', 'Μι-/Σολ': 'Em/G',
    'ΝΤΟ': 'C', 'Λαm': 'Am', 'Ρεmaj7': 'Dmaj7', 'Σι♭': 'Bb', '(Λα-': '(Am',
  };
  for (const [gr, lat] of Object.entries(cases)) assert.equal(tokenToLatin(gr), lat, gr);
});

test('λατινική → ελληνική (προτίμηση χρήστη)', () => {
  assert.equal(t('Am', 0, 'Am', 'greek'), 'Λα-');
  assert.equal(t('Bb', 0, 'F', 'greek'), 'Σιb');
  assert.equal(t('F#m7', 0, 'D', 'greek'), 'Φα#-7');
  assert.equal(t('Cmaj7', 0, 'C', 'greek'), 'Ντοmaj7');
  assert.equal(t('D/F#', 0, 'D', 'greek'), 'Ρε/Φα#');
  assert.equal(transposeChordText('(Am', 2, 'Am', 'greek'), '(Σι-');
});

test('εκτίμηση τόνου', () => {
  const k = (s) => inferKey(s.split(' ').map(parseChord));
  assert.equal(k('Am G F E Am'), 'Am');
  assert.equal(k('G C D G'), 'G');
  assert.equal(k('Dm A# C Dm'), 'Dm');
  assert.equal(k('F C Dm Bb F'), 'F');
  assert.equal(k('Em C G D Em'), 'Em');
  assert.equal(k('D A G'), 'D');
  assert.equal(inferKey([]), null);
});
