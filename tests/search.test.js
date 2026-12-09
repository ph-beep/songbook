import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchSongs } from '../js/search.js';

const songs = [
  { title: 'Χαράζει νωρίς', firstLine: 'μια γραμμή δοκιμής' },
  { title: 'Ο δρόμος χαράζει', firstLine: 'άλλη γραμμή' },
  { title: 'Άσπρο σύννεφο', firstLine: 'κάτι χαράζει εδώ' },
  { title: 'Βραδινός καιρός', firstLine: 'νυχτερινή δοκιμή' },
  { title: 'Αυλή', firstLine: 'λέξεις' },
];
const titles = (q) => searchSongs(songs, q).map((s) => s.title);

test('κενό πεδίο: όλα αλφαβητικά (τα τονισμένα μαζί με τα άτονα)', () => {
  assert.deepEqual(titles(''), ['Άσπρο σύννεφο', 'Αυλή', 'Βραδινός καιρός', 'Ο δρόμος χαράζει', 'Χαράζει νωρίς']);
  assert.deepEqual(titles('   '), titles(''));
});

test('κατάταξη: αρχή τίτλου, λέξη τίτλου, πρώτη γραμμή', () => {
  assert.deepEqual(titles('χαρ'), ['Χαράζει νωρίς', 'Ο δρόμος χαράζει', 'Άσπρο σύννεφο']);
});

test('αγνοεί τόνους, κεφαλαία, τελικό σίγμα', () => {
  assert.deepEqual(titles('ΧΑΡ'), titles('χαρ'));
  assert.deepEqual(titles('χάρ'), titles('χαρ'));
  assert.deepEqual(titles('ασπ'), ['Άσπρο σύννεφο']);
  assert.deepEqual(titles('καιρος'), ['Βραδινός καιρός']);
  assert.deepEqual(titles('νος κ'), ['Βραδινός καιρός']);
});

test('μέσα σε λέξη και στην πρώτη γραμμή', () => {
  assert.deepEqual(titles('ννεφ'), ['Άσπρο σύννεφο']);
  assert.deepEqual(titles('νυχτ'), ['Βραδινός καιρός']);
  assert.deepEqual(titles('ζζζ'), []);
});
