import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderSong, displayChord } from '../js/render.js';

const seg = (c, t) => `<span class="sg"><span class="c">${c}</span><span class="t">${t}</span></span>`;

test('συγχορδία πάνω από τη συλλαβή, με transpose', () => {
  const html = renderSong('{title: Δοκιμή}\n{key: Am}\n[Am]λέ[G]ξη', { shift: 2, key: 'Am' });
  assert.equal(html, `<div class="ln ch">${seg('Bm', 'λέ')}${seg('A', 'ξη')}</div>`);
});

test('σχόλια, κενά, σκέτος στίχος, escape HTML', () => {
  const html = renderSong('{c: x2}\n\nσκέτο <κείμενο> & "άλλο"', {});
  assert.equal(html, [
    '<div class="cmt">x2</div>',
    '<div class="gap"></div>',
    '<div class="ln"><span class="t">σκέτο &lt;κείμενο&gt; &amp; &quot;άλλο&quot;</span></div>',
  ].join('\n'));
});

test('κείμενο πριν την πρώτη συγχορδία και συγχορδία στο τέλος', () => {
  const html = renderSong('πριν [C]μετά [G]', { key: 'C' });
  assert.equal(html, `<div class="ln ch">${seg('', 'πριν ')}${seg('C', 'μετά ')}${seg('G', '')}</div>`);
});

test('γραμμή μόνο με συγχορδίες: μία σειρά, κρατά τα κενά', () => {
  assert.equal(
    renderSong('[Am]   [G]  [F]', { key: 'Am', shift: 2 }),
    '<div class="ln co"><span class="c">Bm</span>   <span class="c">A</span>  <span class="c">G</span></div>',
  );
});

test('σωστή γραφή για τον τόνο και στο 0, ελληνική σημειογραφία', () => {
  assert.match(renderSong('[A#]λέξη', { key: 'Dm' }), /<span class="c">Bb<\/span>/);
  assert.match(renderSong('[Am]λέξη', { key: 'Am', notation: 'greek' }), /<span class="c">Λα-<\/span>/);
  assert.match(renderSong('[(G)-F]λέξη', { key: 'C', shift: 2 }), /<span class="c">\(A\)-G<\/span>/);
  assert.equal(displayChord('Bbm', { notation: 'greek' }), 'Σιb-');
});
