import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeText } from '../js/text.js';

test('αγνοεί τόνους, διαλυτικά, κεφαλαία και τελικό σίγμα', () => {
  assert.equal(normalizeText('ΞΗΜΕΡΏΝΕΙ'), 'ξημερωνει');
  assert.equal(normalizeText('Καιρός'), 'καιροσ');
  assert.equal(normalizeText('Προϊόν ΐ ΰ'), 'προιον ι υ');
  assert.equal(normalizeText('ΆΈΉΊΌΎΏ'), 'αεηιουω');
});

test('αγνοεί αποστρόφους και σημεία στίξης', () => {
  assert.equal(normalizeText("Να σ' αγαπώ"), normalizeText('Να σ αγαπώ'));
  assert.equal(normalizeText("Δοκιμή να 'ναι"), normalizeText('Δοκιμή να ναι'));
  assert.equal(normalizeText('Τι είν’ αυτό;'), 'τι ειν αυτο');
  assert.equal(normalizeText('  Ένα,   δύο!  '), 'ενα δυο');
});
