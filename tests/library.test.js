import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeIntoLibrary, makeBackup, parseBackup, restoreBackup, backupFileName } from '../js/library.js';
import { importText } from '../js/importer.js';

const doc1 = '# **Ένα Am**\nAm\nπρώτη εκδοχή\n# **Δύο**\nμόνο λόγια';
const doc2 = '# **ΈΝΑ Am**\nAm   G\nδεύτερη εκδοχή\n# **Δύο**\nμόνο λόγια\n# **Τρία Em**\nEm\nκαινούργιο';

test('πρώτη εισαγωγή: όλα νέα, με τόνο live 0 και χωρίς capo', () => {
  const { library, added } = mergeIntoLibrary([], importText(doc1).songs, 1000);
  assert.equal(library.length, 2);
  assert.deepEqual(added, ['Ένα', 'Δύο']);
  for (const s of library) {
    assert.ok(s.id);
    assert.equal(s.transpose, 0);
    assert.equal(s.scrollSpeed, null);
    assert.equal('capo' in s, false);
  }
});

test('επανεισαγωγή: ενημερώνει χωρίς διπλά και κρατά τόνο live και κύλιση', () => {
  const first = mergeIntoLibrary([], importText(doc1).songs, 1000).library;
  first[0].transpose = 2;
  first[0].scrollSpeed = 35;
  const { library, added, updated, unchanged, notInImport } = mergeIntoLibrary(first, importText(doc2).songs, 2000);
  assert.equal(library.length, 3);
  assert.deepEqual(added, ['Τρία']);
  assert.deepEqual(updated, ['Ένα']);
  assert.deepEqual(unchanged, ['Δύο']);
  assert.deepEqual(notInImport, []);
  const one = library[0];
  assert.equal(one.id, first[0].id);
  assert.equal(one.title, 'ΈΝΑ');
  assert.equal(one.transpose, 2);
  assert.equal(one.scrollSpeed, 35);
  assert.equal(one.createdAt, 1000);
  assert.equal(one.updatedAt, 2000);
  assert.equal(one.firstLine, 'δεύτερη εκδοχή');
});

test('δεν σβήνει τραγούδια που λείπουν από την εισαγωγή', () => {
  const lib = mergeIntoLibrary([], importText(doc2).songs).library;
  const { library, notInImport } = mergeIntoLibrary(lib, importText(doc1).songs);
  assert.equal(library.length, 3);
  assert.deepEqual(notInImport, ['Τρία']);
});

test('αντίγραφο ασφαλείας: εξαγωγή και επαναφορά με τόνο live', () => {
  const lib = mergeIntoLibrary([], importText(doc2).songs, 1000).library;
  lib[2].transpose = -3;
  lib[2].scrollSpeed = 20;
  const text = JSON.stringify(makeBackup(lib, { notation: 'greek' }, Date.UTC(2026, 11, 9)));
  const backup = parseBackup(text);
  assert.ok(backup);
  assert.equal(backup.exportedAt, '2026-12-09T00:00:00.000Z');

  // σε άδεια συσκευή
  const fresh = restoreBackup([], backup);
  assert.equal(fresh.library.length, 3);
  assert.deepEqual(fresh.added, ['ΈΝΑ', 'Δύο', 'Τρία']);
  assert.equal(fresh.library[2].transpose, -3);
  assert.equal(fresh.library[2].scrollSpeed, 20);
  assert.deepEqual(fresh.settings, { notation: 'greek' });

  // σε συσκευή με άλλη έκδοση: αντικαθιστά όσα ταιριάζουν, κρατά τα υπόλοιπα
  const other = mergeIntoLibrary([], importText('# **Τρία Em**\nEm\nάλλο\n# **Τέσσερα**\nλόγια').songs).library;
  const r = restoreBackup(other, backup);
  assert.equal(r.library.length, 4);
  assert.deepEqual(r.replaced, ['Τρία']);
  assert.deepEqual(r.added, ['ΈΝΑ', 'Δύο']);
  const three = r.library.find((s) => s.title === 'Τρία');
  assert.equal(three.id, other[0].id);
  assert.equal(three.transpose, -3);
});

test('αντίγραφο: απορρίπτει ξένα αρχεία και άκυρες εγγραφές, αγνοεί παλιό capo', () => {
  assert.equal(parseBackup('{"a":1}'), null);
  assert.equal(parseBackup('# **Τίτλος**'), null);
  const r = restoreBackup([], {
    app: 'songbook',
    songs: [{ title: 'Χ', chordpro: '{title: Χ}', capo: 3, transpose: 40 }, { title: 5 }],
  });
  assert.equal(r.invalid, 1);
  assert.equal(r.library[0].transpose, 11);
  assert.equal('capo' in r.library[0], false);
  assert.equal(backupFileName(Date.UTC(2026, 11, 9)), 'songbook-2026-12-09.backup.json');
});
