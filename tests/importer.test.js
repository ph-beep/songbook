// Όλοι οι στίχοι εδώ είναι εικονικοί (δοκιμαστικό κείμενο).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { importText, detectFormat, classifyLine, placeChords } from '../js/importer.js';

const body = (song) => song.chordpro.split('\n').filter((l) => !/^\{(title|key):/.test(l));
const md = (...lines) => lines.join('\n');

test('αναγνώριση μορφής', () => {
  assert.equal(detectFormat('# **Τίτλος Am**\nκείμενο'), 'markdown');
  assert.equal(detectFormat('{title: Χ}\n[Am]κείμενο'), 'chordpro');
  assert.equal(detectFormat('[Am]ένα κείμενο\n[G]δύο κείμενο'), 'chordpro');
  assert.equal(detectFormat('Am   G\nένα κείμενο\n[Chorus]\nF\nδύο'), 'plain');
});

test('ταξινόμηση γραμμών', () => {
  assert.equal(classifyLine('Am G F   ] 2x').type, 'chords');
  assert.equal(classifyLine('Am G F   ] 2x').repeat, 2);
  assert.equal(classifyLine('Dm   C    A#    C   X6').repeat, 6);
  assert.equal(classifyLine('Hola, hola').type, 'text');
  assert.equal(classifyLine('A day in the sun').type, 'text');
  assert.equal(classifyLine('μια γραμμή κειμένου').type, 'text');
  assert.equal(classifyLine('Intro').type, 'label');
  assert.equal(classifyLine('Εισαγωγή:').label, 'Εισαγωγή');
  assert.equal(classifyLine('(Ρεφρέν)').label, 'Ρεφρέν');
  assert.equal(classifyLine('[Verse 1]').label, 'Verse 1');
  assert.equal(classifyLine('Λα-   Ρε-   Μι7').type, 'chords');
  assert.equal(classifyLine('Am  G  Fzz  C').type, 'chords');
});

test('συγχορδίες στη σωστή συλλαβή', () => {
  const items = [{ col: 0, text: 'Am' }, { col: 12, text: 'G' }];
  assert.equal(placeChords(items, '    μια γραμμή εδώ'), '[Am]    μια γραμ[G]μή εδώ');
  assert.equal(placeChords([{ col: 10, text: 'C' }], 'λίγο'), 'λίγο      [C]');
});

test('Google Doc: επικεφαλίδα, escapes, επαναλήψεις, συγχώνευση', () => {
  const { songs, report } = importText(md(
    '# **Πρώτο δοκιμαστικό Am**',
    '',
    'Am G F   \\] 2x  ',
    '',
    'Am          G  ',
    '    μια γραμμή για δοκιμή  ',
    'F    A\\#  ',
    'άλλη μια γραμμή εδώ',
    'λέξη\\*\\*\\* λέξη',
  ));
  assert.equal(report.format, 'markdown');
  assert.equal(songs.length, 1);
  const s = songs[0];
  assert.equal(s.title, 'Πρώτο δοκιμαστικό');
  assert.equal(s.key, 'Am');
  assert.equal(s.keySource, 'heading');
  assert.deepEqual(body(s), [
    '[Am]   [G]  [F]',
    '{c: x2}',
    '',
    '[Am]    μια γραμ[G]μή για δοκιμή',
    '[F]άλλη [A#]μια γραμμή εδώ',
    'λέξη*** λέξη',
  ]);
  assert.equal(s.firstLine, 'μια γραμμή για δοκιμή');
  assert.equal(report.lines.chords, 3);
  assert.equal(report.lines.chordOnly, 1);
  assert.equal(report.lines.repeats, 1);
  assert.equal(report.unknownTokens.count, 0);
});

test('ετικέτες, κολλημένες και ασυνήθιστες συγχορδίες, άγνωστα tokens', () => {
  const { songs, report } = importText(md(
    '# **Δεύτερο Em**',
    'Intro',
    'Em   X4',
    'EmAm  F',
    'λόγια δοκιμής',
    ' (G)-F     (Am',
    'κι άλλα λόγια εδώ',
    'Am  G  Fzz  C',
  ));
  assert.deepEqual(body(songs[0]), [
    '{c: Intro}',
    '[Em]',
    '{c: x4}',
    '[Em][Am]λόγια [F]δοκιμής',
    'κ[(G)-F]ι άλλα λόγ[(Am]ια εδώ',
    '[Am]    [G]   [Fzz]     [C]', // τα κενά κρατούν τις αρχικές στήλες
  ]);
  assert.equal(report.lines.labels, 1);
  assert.equal(report.unusualTokens.count, 3);
  assert.deepEqual(report.unknownTokens.distinct, ['Fzz']);
});

test('κανόνας bold: νέο τραγούδι μέσα σε ενότητα (και αναφέρεται)', () => {
  const { songs, report } = importText(md(
    '# **Ενότητα δοκιμής**',
    '**Υπότιτλος αμέσως μετά**',
    '',
    'στίχος ένα',
    'στίχος δύο',
    '',
    '**Κρυφός τίτλος**',
    '',
    'στίχος τρία',
    '',
    '**Dm C G και μετά δύο φορές Am**',
    'στίχος τέσσερα',
    '**Τίτλος κολλητά στον στίχο**',
    '',
    'στίχος πέντε',
    '**έμφαση μέσα στη στροφή**',
    'στίχος έξι',
  ));
  assert.deepEqual(songs.map((s) => s.title), ['Ενότητα δοκιμής', 'Κρυφός τίτλος', 'Τίτλος κολλητά στον στίχο']);
  assert.deepEqual(report.boldSplits, [
    { inside: 'Ενότητα δοκιμής', line: 7, title: 'Κρυφός τίτλος' },
    { inside: 'Ενότητα δοκιμής', line: 13, title: 'Τίτλος κολλητά στον στίχο' },
  ]);
  assert.equal(songs[0].hasChords, false);
  assert.equal(songs[0].key, null);
  // η bold γραμμή με συγχορδίες είναι οδηγία, όχι τίτλος
  assert.deepEqual(body(songs[1]), ['στίχος τρία', '', '[Dm] [C] [G] και μετά δύο φορές [Am]', 'στίχος τέσσερα']);
  assert.equal(songs[1].hasChords, true);
  // bold χωρίς κενή γραμμή γύρω του μένει στίχος
  assert.deepEqual(body(songs[2]), ['στίχος πέντε', 'έμφαση μέσα στη στροφή', 'στίχος έξι']);
  assert.equal(report.lines.instructions, 1);
  assert.equal(report.withoutChords, 2);
});

test('διπλά: ίδιο περιεχόμενο αφαιρείται, διαφορετικό κρατιέται και αναφέρεται', () => {
  const { songs, report } = importText(md(
    '# **Ίδιο Em**', 'Em', 'κείμενο ένα',
    '# **Άλλο**', 'κείμενο Α',
    '# **ίδιο Em**', 'Em', 'κείμενο ένα',
    '# **ΆΛΛΟ**', 'κείμενο Β εντελώς διαφορετικό',
  ));
  assert.deepEqual(songs.map((s) => s.title), ['Ίδιο', 'Άλλο', 'ΆΛΛΟ (2)']);
  assert.deepEqual(report.duplicatesRemoved, [{ title: 'ίδιο', line: 6, keptLine: 1 }]);
  assert.deepEqual(report.sameTitleDifferent, [{ title: 'ΆΛΛΟ', line: 9, firstLine: 4, renamedTo: 'ΆΛΛΟ (2)' }]);
  assert.equal(report.sections, 4);
  assert.equal(report.songs, 3);
});

test('επικεφαλίδα με πολλές συγχορδίες και επικεφαλίδα χωρίς τόνο', () => {
  const { songs, report } = importText(md(
    '# **Ανοιχτό D A G**',
    '',
    '# **Χωρίς τόνο**',
    'Dm      A#     C',
    'ένα δύο τρία τέσσερα',
    'Dm',
    'πέντε',
  ));
  assert.equal(songs[0].title, 'Ανοιχτό');
  assert.deepEqual(body(songs[0]), ['[D] [A] [G]']);
  assert.equal(songs[0].key, 'D');
  assert.equal(songs[0].keySource, 'inferred');
  assert.equal(songs[1].key, 'Dm');
  assert.equal(songs[1].keySource, 'inferred');
  assert.deepEqual(report.keys, { heading: 0, inferred: 2, none: 0 });
});

test('επικόλληση από site: τίτλος, τόνος, ετικέτες, ελληνική σημειογραφία', () => {
  const { songs, format } = importText(md(
    'Τίτλος από site',
    'Τόνος: Λα-',
    '',
    '[Verse 1]',
    'Λα-     Ρε-',
    'κείμενο δοκιμής εδώ',
    '',
    '[Chorus]',
    'Φα    Σολ7',
    'δεύτερη γραμμή',
  ));
  assert.equal(format, 'plain');
  assert.equal(songs[0].title, 'Τίτλος από site');
  assert.equal(songs[0].key, 'Am');
  assert.deepEqual(body(songs[0]), [
    '{c: Verse 1}', '[Am]κείμενο [Dm]δοκιμής εδώ', '', '{c: Chorus}', '[F]δεύτερ[G7]η γραμμή',
  ]);
});

test('επικόλληση με δοσμένο τίτλο: η πρώτη γραμμή μένει στίχος', () => {
  const { songs } = importText('Am\nπρώτη γραμμή\nδεύτερη', { title: 'Από τον χρήστη' });
  assert.equal(songs[0].title, 'Από τον χρήστη');
  assert.equal(songs[0].firstLine, 'πρώτη γραμμή');
});

test('έτοιμο ChordPro', () => {
  const { songs, format, report } = importText('{title: Δοκιμή}\n{key: G}\n[G]πρώτη [C]γραμμή\n{c: Ρεφρέν}\n[Ρε]δεύτερη\n{c: x2}');
  assert.equal(format, 'chordpro');
  assert.equal(songs[0].key, 'G');
  assert.deepEqual(body(songs[0]), ['[G]πρώτη [C]γραμμή', '{c: Ρεφρέν}', '[D]δεύτερη', '{c: x2}']);
  assert.equal(report.lines.chords, 2);
  assert.equal(report.lines.repeats, 1);
  assert.equal(report.lines.labels, 1);
});

test('τραγούδι μόνο με στίχους', () => {
  const { songs } = importText(md('# **Μόνο λόγια**', 'πρώτη', 'δεύτερη'));
  assert.equal(songs[0].hasChords, false);
  assert.equal(songs[0].key, null);
  assert.equal(songs[0].chordpro, '{title: Μόνο λόγια}\nπρώτη\nδεύτερη');
});
