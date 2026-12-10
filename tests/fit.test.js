import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FONT, autoFontPx, finalFontPx, breakCandidates, sliceRow, splitRows, chooseBreaks } from '../js/fit.js';
import { songLines } from '../js/render.js';

// Μέτρηση «σταθερού πλάτους» για τα tests: κάθε χαρακτήρας = 1.
// Τμήμα με συγχορδία πάνω από στίχο: όσο το μεγαλύτερο από (συγχορδία + 1 κενό) και στίχο.
const measureFor = (kind) => (row) => row.reduce((sum, s) => {
  if (kind === 'ly') return sum + s.text.length;
  if (kind === 'co') return sum + (s.chord?.length ?? 0) + s.text.length;
  return sum + Math.max(s.chord === null ? 0 : s.chord.length + 1, s.text.length);
}, 0);

const lineOf = (cp) => songLines(cp, {}).find((it) => it.type === 'line');
const show = (rows) => rows.map((r) => r.map((s) => `${s.chord ?? '·'}|${s.text}`).join(' '));

function wrap(cp, first, rest = first) {
  const { kind, segs } = lineOf(cp);
  const m = measureFor(kind);
  const rows = splitRows(segs, chooseBreaks(segs, kind, m, first, rest));
  rows.forEach((r, k) => assert.ok(m(r) <= (k ? rest : first), `η σειρά ${k} χωράει`));
  return show(rows);
}

test('αυτόματο μέγεθος: χωράει η μεγαλύτερη γραμμή, μέσα στα όρια 16–24', () => {
  assert.equal(autoFontPx(400, 373), 18); // 20·373/400 = 18.65
  assert.equal(autoFontPx(900, 373), 16); // δεν πέφτει κάτω από το ελάχιστο
  assert.equal(autoFontPx(100, 373), 24); // ούτε πάνω από το μέγιστο
  assert.equal(autoFontPx(0, 373), 24); // τραγούδι χωρίς γραμμές
  // οριζόντια: ανώτατο 20px, για να χωράνε περισσότεροι στίχοι στο μικρό ύψος
  assert.equal(autoFontPx(100, 840, { max: FONT.maxLandscape }), 20);
  assert.equal(autoFontPx(900, 840, { max: FONT.maxLandscape }), 18);
  assert.equal(finalFontPx(18, 2), 20);
  assert.equal(finalFontPx(16, -20), 10);
});

test('σπάει πριν από συγχορδία· η συγχορδία πάει κάτω μαζί με τη συλλαβή της', () => {
  assert.deepEqual(wrap('[Am]πρώτη λέξη [G]δεύτερη λέξη [F]τρίτη λέξη', 26), [
    'Am|πρώτη λέξη  G|δεύτερη λέξη',
    'F|τρίτη λέξη',
  ]);
});

test('προτιμά το σημείο πριν από συγχορδία, ακόμα κι αν χωράει μία λέξη ακόμα', () => {
  // Ως το «τέσσερα» το πλάτος είναι 20 και χωράει. Πριν από το G είναι 12, δηλαδή ≥ 60% του 20,
  // οπότε η σειρά σπάει εκεί.
  assert.deepEqual(wrap('[Am]ένα δύο τρία [G]τέσσερα πέντε έξι', 20), [
    'Am|ένα δύο τρία',
    'G|τέσσερα πέντε έξι',
  ]);
});

test('σε κενό μέσα στο κείμενο: η συγχορδία μένει πάνω, η συνέχεια δεν έχει συγχορδία', () => {
  assert.deepEqual(wrap('[Am]ένα δύο τρία τέσσερα πέντε', 15, 13), [
    'Am|ένα δύο τρία',
    '·|τέσσερα πέντε',
  ]);
});

test('ποτέ στη μέση λέξης: αν δεν υπάρχει κενό, η γραμμή δεν σπάει', () => {
  const { kind, segs } = lineOf('[Am]λέ[G]ξη[F]μακριά');
  assert.deepEqual(breakCandidates(segs, kind), []);
  assert.deepEqual(chooseBreaks(segs, kind, measureFor(kind), 5), []);
});

test('μόνο στίχος: σπάει στα κενά, οι συνέχειες με εσοχή (μικρότερο όριο)', () => {
  assert.deepEqual(wrap('ένα δύο τρία τέσσερα', 10, 8), ['·|ένα δύο', '·|τρία', '·|τέσσερα']);
});

test('μόνο συγχορδίες: σπάει ανάμεσα σε συγχορδίες και κρατά τα κενά ανάμεσά τους', () => {
  assert.deepEqual(wrap('[Am]   [G]   [F]   [C]', 9), ['Am|    G|', 'F|    C|']);
});

test('sliceRow: κόβει τα τελικά κενά, κρατά τα αρχικά κενά κάτω από συγχορδία', () => {
  const { segs } = lineOf('[Am]ένα  [G] δύο  ');
  assert.deepEqual(sliceRow(segs, null, { seg: 1, at: 0 }), [{ chord: 'Am', text: 'ένα' }]);
  assert.deepEqual(sliceRow(segs, { seg: 1, at: 0 }, null), [{ chord: 'G', text: ' δύο  ' }]);
});
