// Κατάλογος: εικονικοί δίσκοι και τίτλοι (όχι πραγματικοί).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { matchKey, searchUrl, parseLiveList, toggleLive, buildCatalogView } from '../js/catalog.js';

const CATALOG = {
  name: 'Δοκιμή',
  search: 'Καλλιτέχνης στίχοι συγχορδίες',
  albums: [
    { title: 'Δεύτερος δίσκος', year: 1995, kind: 'studio', tracks: ['Γαλάζιο φεγγάρι', 'Πρώτο τραγούδι'] },
    { title: 'Πρώτος δίσκος', year: 1990, kind: 'studio',
      tracks: ['Πρώτο τραγούδι', { title: 'Λόγια να \'ρθουν δοκιμή', aka: ['Λογάκια δοκιμή'] }, 'Άλλο ένα'] },
  ],
};
const song = (title) => ({ id: title, title });

test('matchKey: τόνοι, κεφαλαία, απόστροφοι, παρένθεση στο τέλος', () => {
  assert.equal(matchKey('ΦΕΓΓΑΡΆΚΙ (2)'), matchKey('φεγγαράκι'));
  assert.equal(matchKey("Πες να 'ρθει"), matchKey('Πες να ρθει'));
  assert.equal(matchKey('Ζαΐρα 2'), 'ζαιρα 2');
});

test('σύνδεσμος αναζήτησης Google', () => {
  assert.equal(searchUrl('Γαλάζιο φεγγάρι', 'Στόκας στίχοι συγχορδίες'),
    'https://www.google.com/search?q=' + encodeURIComponent('Γαλάζιο φεγγάρι Στόκας στίχοι συγχορδίες'));
});

test('λίστα live: κουκκίδες, αρίθμηση, κενά, σχόλια, διπλά', () => {
  assert.deepEqual(parseLiveList('# τίτλος\n- Πρώτο\n2. Δεύτερο\n\n  Τρίτο  \nπρώτο\n• Τέταρτο'), ['Πρώτο', 'Δεύτερο', 'Τρίτο', 'Τέταρτο']);
  assert.deepEqual(toggleLive(['Α', 'Β'], 'β'), ['Α']);
  assert.deepEqual(toggleLive(['Α'], 'Β'), ['Α', 'Β']);
});

test('προβολή: χρονολογικά, μία φορά ανά τραγούδι, aka, υπάρχει/λείπει', () => {
  const v = buildCatalogView(CATALOG, [song('Πρώτο τραγούδι (2)'), song('λογάκια δοκιμή'), song('Διασκευή')], ['Άλλο ένα', 'Εκτός δισκογραφίας']);
  assert.deepEqual(v.albums.map((a) => a.title), ['Πρώτος δίσκος', 'Δεύτερος δίσκος']);
  assert.deepEqual(v.albums[1].tracks.map((t) => t.title), ['Γαλάζιο φεγγάρι']);
  const first = v.albums[0].tracks;
  assert.equal(first[0].song.title, 'Πρώτο τραγούδι (2)');
  assert.equal(first[1].song.title, 'λογάκια δοκιμή');
  assert.equal(first[2].song, null);
  assert.equal(first[2].live, true);
  assert.deepEqual(v.summary, { total: 4, have: 2, missing: 2, liveMissing: 2 });
  assert.deepEqual(v.live.map((e) => [e.title, e.inCatalog, e.album]), [
    ['Άλλο ένα', true, 'Πρώτος δίσκος'],
    ['Εκτός δισκογραφίας', false, null],
  ]);
  assert.deepEqual(v.unmatched, ['Διασκευή']);
});

test('τραγούδι σε single, live και στούντιο: εμφανίζεται στον στούντιο δίσκο', () => {
  const c = { albums: [
    { title: 'Live', year: 1991, kind: 'live', tracks: ['Τραγούδι Α', 'Μόνο live'] },
    { title: 'Single', year: 1992, kind: 'single', tracks: ['Τραγούδι Α', 'Μόνο single'] },
    { title: 'Στούντιο', year: 1993, kind: 'studio', tracks: ['Τραγούδι Α'] },
  ] };
  const v = buildCatalogView(c, [], []);
  assert.deepEqual(v.albums.map((a) => [a.title, a.tracks.map((t) => t.title)]), [
    ['Live', ['Μόνο live']], ['Single', ['Μόνο single']], ['Στούντιο', ['Τραγούδι Α']],
  ]);
});

test('ίδιος τίτλος, άλλο τραγούδι: το key τα κρατά χωριστά', () => {
  const c = { albums: [
    { title: 'Στούντιο', year: 2000, kind: 'studio', tracks: ['Ίδιος τίτλος'] },
    { title: 'Live', year: 2001, kind: 'live', tracks: [{ title: 'Ίδιος τίτλος (διασκευή)', key: 'Ίδιος τίτλος διασκευή' }] },
  ] };
  const v = buildCatalogView(c, [{ id: 'x', title: 'Ίδιος τίτλος' }], []);
  assert.deepEqual(v.albums.map((a) => a.tracks.map((t) => [t.title, Boolean(t.song)])), [
    [['Ίδιος τίτλος', true]], [['Ίδιος τίτλος (διασκευή)', false]],
  ]);
});

test('live που υπάρχει στη βιβλιοθήκη πάει μετά από όσα λείπουν', () => {
  const v = buildCatalogView(CATALOG, [song('Άλλο ένα')], ['Άλλο ένα', 'Γαλάζιο φεγγάρι']);
  assert.deepEqual(v.live.map((e) => [e.title, Boolean(e.song)]), [['Γαλάζιο φεγγάρι', false], ['Άλλο ένα', true]]);
});

test('τα αρχεία καταλόγου είναι έγκυρα: δίσκος, χρονιά, τίτλοι, χωρίς διπλά ανά δίσκο', () => {
  const dir = new URL('../catalogs/', import.meta.url);
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    const c = JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'));
    assert.ok(c.name && c.search && Array.isArray(c.albums) && c.albums.length, f);
    for (const a of c.albums) {
      assert.ok(a.title && Number.isInteger(a.year) && a.tracks.length, `${f}: ${a.title}`);
      const keys = a.tracks.map((t) => matchKey(typeof t === 'string' ? t : t.title));
      assert.equal(new Set(keys).size, keys.length, `${f}: διπλός τίτλος στο «${a.title}»`);
    }
  }
});
