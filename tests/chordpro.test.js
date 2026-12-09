import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLine, firstLyricLine, buildChordPro, parseChordPro, chordsOf, stripChords } from '../js/chordpro.js';

test('γραμμή → τμήματα συγχορδίας/κειμένου', () => {
  assert.deepEqual(parseLine('[Am]μια γραμ[G]μή'), [
    { chord: 'Am', text: 'μια γραμ' },
    { chord: 'G', text: 'μή' },
  ]);
  assert.deepEqual(parseLine('εισαγωγή [C]τέλος'), [
    { chord: null, text: 'εισαγωγή ' },
    { chord: 'C', text: 'τέλος' },
  ]);
  assert.deepEqual(parseLine('[Am]  [G]'), [
    { chord: 'Am', text: '  ' },
    { chord: 'G', text: '' },
  ]);
  assert.equal(stripChords('[Am]μια [G]δοκιμή'), 'μια δοκιμή');
});

test('πρώτη γραμμή στίχου και συγχορδίες σώματος', () => {
  const lines = ['{c: Intro}', '[Am] [G]', '', '[Am]πρώτη [G]γραμμή δοκιμής'];
  assert.equal(firstLyricLine(lines), 'πρώτη γραμμή δοκιμής');
  assert.deepEqual(chordsOf(lines).map((c) => c.root + c.suffix), ['Am', 'G', 'Am', 'G']);
});

test('σύνθεση και ανάγνωση ChordPro', () => {
  const text = buildChordPro({ title: 'Δοκιμή', key: 'Am', lines: ['[Am]ένα', '{c: x2}'] });
  assert.equal(text, '{title: Δοκιμή}\n{key: Am}\n[Am]ένα\n{c: x2}');
  const [song] = parseChordPro(text);
  assert.equal(song.title, 'Δοκιμή');
  assert.equal(song.key, 'Am');
  assert.deepEqual(song.lines, ['[Am]ένα', '{c: x2}']);
});

test('πολλά τραγούδια με {new_song} και ελληνικές συγχορδίες σε []', () => {
  const songs = parseChordPro('{t: Ένα}\n[Λα-]κείμενο\n{new_song}\n{title: Δύο}\n[Ρε7]άλλο');
  assert.equal(songs.length, 2);
  assert.deepEqual(songs[0].lines, ['[Am]κείμενο']);
  assert.deepEqual(songs[1].lines, ['[D7]άλλο']);
});
