// Επικόλληση από Google Docs: HTML με τη μορφή που βάζει ο Chrome στο πρόχειρο.
// Όλοι οι στίχοι είναι εικονικοί.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { htmlToMarkdown, hasDocHeadings } from '../js/clipboard.js';
import { importText } from '../js/importer.js';

const span = (t, w = 400) =>
  `<span style="font-size:11pt;font-family:Arial,sans-serif;color:#000000;background-color:transparent;font-weight:${w};font-style:normal;font-variant:normal;text-decoration:none;vertical-align:baseline;white-space:pre;white-space:pre-wrap;">${t}</span>`;
const p = (...inner) => `<p dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;">${inner.join('')}</p>`;
const h = (n, t) => `<h${n} dir="ltr" style="line-height:1.38;margin-top:20pt;margin-bottom:6pt;">${span(t, 700)}</h${n}>`;
const gdoc = (body) => `<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-0a1b2c">${body}</b>`;

const HTML = gdoc([
  h(1, 'Πρώτο Am'),
  p(span('Am      G'), '<br>', span('    στίχος &amp; δοκιμή'), '<br>', span('F&nbsp;&nbsp;&nbsp;A#'), '<br>', span('άλλος στίχος')),
  '<br>',
  p(span('Κρυφός τίτλος', 700)),
  '<br>',
  p(span('στίχος τρία με '), span('έμφαση', 700), span(' *αστεράκια*')),
  h(2, 'Δεύτερο'),
  p(span('μόνο λόγια')),
  '<h3 dir="ltr">', span('Όχι νέο τραγούδι'), '</h3>',
].join(''));

const MD = [
  '# Πρώτο Am',
  '',
  'Am      G',
  '    στίχος & δοκιμή',
  'F   A\\#',
  'άλλος στίχος',
  '',
  '**Κρυφός τίτλος**',
  '',
  'στίχος τρία με **έμφαση** \\*αστεράκια\\*',
  '',
  '# Δεύτερο',
  '',
  'μόνο λόγια',
  '',
  'Όχι νέο τραγούδι',
].join('\n');

test('HTML Google Docs → Markdown: h1/h2, bold, κενά, escapes', () => {
  assert.equal(htmlToMarkdown(HTML), MD);
});

test('η επικόλληση δίνει ίδιο αποτέλεσμα με το αρχείο .md', () => {
  const fromPaste = importText(htmlToMarkdown(HTML), { format: 'markdown' });
  assert.deepEqual(fromPaste.songs.map((s) => s.title), ['Πρώτο', 'Κρυφός τίτλος', 'Δεύτερο']);
  assert.deepEqual(fromPaste.report.boldSplits.map((b) => b.title), ['Κρυφός τίτλος']);
  const first = fromPaste.songs[0].chordpro.split('\n');
  assert.deepEqual(first, ['{title: Πρώτο}', '{key: Am}', '[Am]    στίχ[G]ος & δοκιμή', '[F]άλλο[A#]ς στίχος']);
  assert.equal(fromPaste.songs[1].chordpro, '{title: Κρυφός τίτλος}\nστίχος τρία με έμφαση *αστεράκια*');
  assert.equal(fromPaste.songs[2].chordpro, '{title: Δεύτερο}\nμόνο λόγια\n\nΌχι νέο τραγούδι');
  // ίδιο αποτέλεσμα με το αντίστοιχο .md
  assert.deepEqual(fromPaste.songs, importText(MD).songs);
});

test('το εξωτερικό <b style="font-weight:normal"> δεν κάνει τα πάντα bold', () => {
  assert.equal(htmlToMarkdown(gdoc(p(span('απλό κείμενο')))), 'απλό κείμενο');
  assert.equal(htmlToMarkdown('<b>έντονο</b> και <strong style="font-weight:400">όχι</strong>'), '**έντονο** και όχι');
});

test('αγνοεί style/σχόλια και τη μορφοποίηση του HTML', () => {
  const html = '<html><head><style>p{color:red}</style></head><body>\n  <!-- σχόλιο -->\n  <h1>Τίτλος</h1>\n  <p>γραμμή</p>\n</body></html>';
  assert.equal(htmlToMarkdown(html), '# Τίτλος\n\nγραμμή');
});

test('αναγνώριση εγγράφου με επικεφαλίδες', () => {
  assert.equal(hasDocHeadings(HTML), true);
  assert.equal(hasDocHeadings('<p>ένα τραγούδι</p>'), false);
  assert.equal(hasDocHeadings(''), false);
});
