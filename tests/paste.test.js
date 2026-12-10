// Επικόλληση από site: συνθετικές σελίδες με εικονικούς στίχους (όχι πραγματικά τραγούδια).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPastedSong, cleanedFieldText, importPastedSong, normalizeLines } from '../js/paste.js';

const NB = ' ';

const SITE = [
  'Αρχική | Καλλιτέχνες | Τραγούδια | Επικοινωνία',
  'Σύνδεση',
  '',
  'Φεγγάρι δοκιμής - Ψεύτικος Καλλιτέχνης',
  'Στίχοι: Κάποιος Στιχουργός',
  'Μουσική: Κάποιος Συνθέτης',
  'Ερμηνεία: Ψεύτικος Καλλιτέχνης',
  'Τόνος: Am',
  'Συγχορδίες: Am G F E7',
  '1.234 προβολές',
  '',
  'Εισαγωγή:',
  `Am${NB}${NB}G${NB}${NB}F`,
  '',
  'Am          G',
  `${NB}${NB}${NB}${NB}πρώτη γραμμή δοκιμής εδώ   `,
  'F           E7',
  'μια δεύτερη γραμμή για το τεστ',
  '',
  'Διαφήμιση',
  '',
  'Am\tG',
  'τρίτη γραμμή με tab στη μέση',
  '',
  'τέταρτη γραμμή χωρίς ακόρντα εδώ',
  'πέμπτη γραμμή χωρίς ακόρντα κι αυτή',
  '',
  'Μοιράσου: Facebook Twitter',
  'Σχόλια (3)',
  '© 2024 site-dokimis.gr',
].join('\n');

test('καθάρισμα σελίδας: μένει μόνο το τραγούδι, ίδιες στήλες', () => {
  const c = cleanPastedSong(SITE);
  assert.equal(c.text, [
    'Εισαγωγή:',
    'Am  G  F',
    '',
    'Am          G',
    '    πρώτη γραμμή δοκιμής εδώ',
    'F           E7',
    'μια δεύτερη γραμμή για το τεστ',
    '',
    'Am      G',
    'τρίτη γραμμή με tab στη μέση',
    '',
    'τέταρτη γραμμή χωρίς ακόρντα εδώ',
    'πέμπτη γραμμή χωρίς ακόρντα κι αυτή',
  ].join('\n'));
  assert.equal(c.key, 'Am');
  assert.equal(c.capo, 0);
  assert.equal(c.titleGuess, 'Φεγγάρι δοκιμής');
  // 23 γραμμές με κείμενο, 10 κρατήθηκαν, ο τόνος δεν μετρά ως θόρυβος
  assert.equal(c.removed, 12);
});

test('εισαγωγή από site: τίτλος, τόνος του site, η συγχορδία μένει πάνω από τη συλλαβή', () => {
  const r = importPastedSong(SITE);
  assert.equal(r.songs.length, 1);
  const s = r.songs[0];
  assert.equal(s.title, 'Φεγγάρι δοκιμής');
  assert.equal(s.key, 'Am');
  assert.equal(s.keySource, 'heading');
  assert.ok(s.chordpro.includes('[F]μια δεύτερη [E7]γραμμή για το τεστ'), s.chordpro);
  assert.ok(!/στιχουργ|συνθέτ|προβολ|facebook|σχόλια/i.test(s.chordpro));
});

test('ο τίτλος που δίνεται έχει προτεραιότητα', () => {
  assert.equal(importPastedSong(SITE, { title: 'Άλλος τίτλος' }).songs[0].title, 'Άλλος τίτλος');
});

test('Capo N: οι συγχορδίες πάνε +N στον πραγματικό τόνο και το capo δεν αποθηκεύεται', () => {
  const page = ['Τόνος: Am   Capo: 2', '', 'Am    G', 'λόγια δοκιμής για το τάστο', 'F       E', 'κι άλλη μια γραμμή εδώ'].join('\n');
  const r = importPastedSong(page, { title: 'Δοκιμή τάστου' });
  const s = r.songs[0];
  assert.equal(r.clean.capo, 2);
  assert.equal(s.key, 'Bm');
  assert.ok(s.chordpro.includes('[Bm]λόγια [A]δοκιμής'), s.chordpro);
  assert.ok(s.chordpro.includes('[G]κι άλλη [F#]μια'), s.chordpro);
  assert.ok(!/capo/i.test(s.chordpro));
  assert.ok(!/capo/i.test(JSON.stringify(s)));
});

test('«Capo 3» μόνο του και ελληνική γραφή «Καποτάστο στο 1ο»', () => {
  assert.equal(cleanPastedSong('Capo 3\n\nC     G\nλόγια λόγια λόγια').capo, 3);
  assert.equal(cleanPastedSong('Καποτάστο στο 1ο τάστο\n\nC     G\nλόγια λόγια λόγια').capo, 1);
  assert.equal(cleanPastedSong('Χωρίς capo\n\nC     G\nλόγια λόγια λόγια').capo, 0);
});

test('δεύτερη προεπισκόπηση μετά από διόρθωση στο πεδίο: κρατά τόνο και capo', () => {
  const page = 'Μενού\nΤόνος: Am\nCapo 2\n\nAm     G\nλόγια δοκιμής για το τάστο';
  const first = cleanPastedSong(page);
  const again = importPastedSong(cleanedFieldText(first), { title: 'Δοκιμή' });
  assert.equal(again.clean.capo, 2);
  assert.equal(again.clean.removed, 0);
  assert.equal(again.songs[0].key, 'Bm');
});

test('μόνο στίχοι: κρατά το κείμενο, πετά τίτλο, καλλιτέχνη και σχετικά τραγούδια', () => {
  const page = [
    'Μενού',
    'Ψεύτικος Καλλιτέχνης',
    '',
    'Στίχοι: Κάποιος',
    '',
    'Ψεύτικο τραγούδι',
    '',
    'πρώτος στίχος χωρίς καμία συγχορδία',
    'δεύτερος στίχος κι αυτός εδώ',
    '',
    'τρίτος στίχος μετά από κενό',
    '', '', '', '',
    'Σχετικά τραγούδια',
    'Άλλο τραγούδι',
    'Κι άλλο ένα',
  ].join('\n');
  const c = cleanPastedSong(page, { title: 'Ψεύτικο τραγούδι' });
  assert.equal(c.text, 'πρώτος στίχος χωρίς καμία συγχορδία\nδεύτερος στίχος κι αυτός εδώ\n\nτρίτος στίχος μετά από κενό');
  const r = importPastedSong(page, { title: 'Ψεύτικο τραγούδι' });
  assert.equal(r.songs[0].hasChords, false);
  assert.equal(r.songs[0].firstLine, 'πρώτος στίχος χωρίς καμία συγχορδία');
});

test('διαφήμιση ανάμεσα σε στροφές μόνο με στίχους: κρατιούνται και οι δύο στροφές', () => {
  const page = 'πρώτη στροφή γραμμή ένα\nπρώτη στροφή γραμμή δύο\n\nΔιαφήμιση\n\nδεύτερη στροφή γραμμή ένα\nδεύτερη στροφή γραμμή δύο';
  assert.equal(cleanPastedSong(page).text,
    'πρώτη στροφή γραμμή ένα\nπρώτη στροφή γραμμή δύο\n\nδεύτερη στροφή γραμμή ένα\nδεύτερη στροφή γραμμή δύο');
});

test('ChordPro δεν πειράζεται', () => {
  const cho = '{title: Δοκιμή}\n[Am]λόγια [G]εδώ\n[F]κι άλλα [E]λόγια';
  const c = cleanPastedSong(cho);
  assert.equal(c.format, 'chordpro');
  assert.equal(c.text, cho);
});

test('NBSP, tabs ανά 8 στήλες, αόρατοι χαρακτήρες, τελικά κενά', () => {
  assert.deepEqual(normalizeLines(`a\tb\n${NB}${NB}x​  \nab\tc`), ['a       b', '  x', 'ab      c']);
});
