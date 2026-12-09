// Η εφαρμογή: αναζήτηση → τραγούδι → εισαγωγή/ρυθμίσεις. Όλα μένουν στη συσκευή.

import { importText } from './importer.js';
import {
  mergeIntoLibrary, makeBackup, parseBackup, restoreBackup, backupFileName, TRANSPOSE_MIN, TRANSPOSE_MAX,
} from './library.js';
import { searchSongs } from './search.js';
import { renderSong, displayChord } from './render.js';
import { liveKeys } from './chords.js';
import { htmlToMarkdown, hasDocHeadings } from './clipboard.js';
import * as db from './db.js';

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const state = {
  songs: [],
  settings: { notation: 'latin' },
  current: null,
  pending: null, // προεπισκόπηση εισαγωγής που περιμένει «Αποθήκευση»
  fromApp: false, // ήρθαμε με πλοήγηση μέσα στην εφαρμογή (άρα το «πίσω» μένει μέσα)
};

const notation = () => state.settings.notation;
const keyLabel = (k) => (k ? displayChord(k, { notation: notation() }) : '');

// ---------- Πλοήγηση ----------

function showView(name) {
  for (const v of ['search', 'song', 'import']) $(`view-${v}`).hidden = v !== name;
}

function route() {
  const m = /^#\/song\/(.+)$/.exec(location.hash);
  if (m) showSong(decodeURIComponent(m[1]));
  else if (location.hash === '#/import') showImport();
  else showSearch();
}

function goHome() {
  // Συγχρονισμένα μέσα στο πάτημα, ώστε ο Chrome να ανοίξει το πληκτρολόγιο.
  showSearch();
  if (state.fromApp) {
    state.fromApp = false;
    history.back();
  } else {
    location.replace('#/');
  }
}

// ---------- Αναζήτηση ----------

function showSearch() {
  showView('search');
  const q = $('q');
  q.value = '';
  renderResults();
  window.scrollTo(0, 0);
  q.focus({ preventScroll: true });
}

function renderResults() {
  const list = searchSongs(state.songs, $('q').value);
  const msg = $('search-msg');
  if (!state.songs.length) {
    msg.innerHTML = 'Δεν υπάρχουν ακόμη τραγούδια.<br>Πάτα ⚙ για εισαγωγή.';
    msg.hidden = false;
  } else if (!list.length) {
    msg.textContent = 'Κανένα αποτέλεσμα';
    msg.hidden = false;
  } else {
    msg.hidden = true;
  }
  $('results').innerHTML = list
    .map((s) => {
      const key = s.key ? keyLabel(liveKeys(s.key, s.transpose).current) : '';
      const first = s.hasChords ? esc(s.firstLine) : `<span class="tag">μόνο στίχοι</span> · ${esc(s.firstLine)}`;
      return `<li><a class="res" href="#/song/${encodeURIComponent(s.id)}">`
        + `<span class="res-title">${esc(s.title)}</span><span class="res-key">${esc(key)}</span>`
        + `<span class="res-first">${first}</span></a></li>`;
    })
    .join('');
}

function openFirstResult() {
  const first = $('results').querySelector('a.res');
  if (!first) return;
  state.fromApp = true;
  location.hash = first.getAttribute('href');
}

// ---------- Τραγούδι ----------

function showSong(id) {
  const song = state.songs.find((s) => s.id === id);
  if (!song) {
    location.replace('#/');
    return;
  }
  state.current = song;
  $('q').blur();
  $('song-title').textContent = song.title;
  renderCurrent();
  showView('song');
  window.scrollTo(0, 0);
}

function renderCurrent() {
  const s = state.current;
  $('song-body').innerHTML = renderSong(s.chordpro, { shift: s.transpose, key: s.key, notation: notation() });
  const bar = $('keybar');
  bar.hidden = !(s.hasChords && s.key);
  if (bar.hidden) return;
  const lk = liveKeys(s.key, s.transpose);
  $('key-current').textContent = keyLabel(lk.current);
  const guess = s.keySource === 'inferred' ? ' (εκτίμηση)' : '';
  $('key-detail').textContent = s.transpose
    ? `αρχικός ${keyLabel(lk.original)}${guess} · ${s.transpose > 0 ? '+' : '−'}${Math.abs(s.transpose)}`
    : `αρχικός τόνος${guess}`;
  $('t-down').disabled = s.transpose <= TRANSPOSE_MIN;
  $('t-up').disabled = s.transpose >= TRANSPOSE_MAX;
}

async function shiftKey(delta) {
  const s = state.current;
  const t = Math.max(TRANSPOSE_MIN, Math.min(TRANSPOSE_MAX, s.transpose + delta));
  if (t === s.transpose) return;
  s.transpose = t;
  renderCurrent();
  await db.saveSong(s);
}

// ---------- Εισαγωγή & ρυθμίσεις ----------

function showImport() {
  showView('import');
  $('q').blur();
  $('lib-count').textContent = `Στη συσκευή: ${state.songs.length} τραγούδια`;
  for (const b of document.querySelectorAll('.notation')) {
    b.setAttribute('aria-checked', String(b.dataset.notation === notation()));
  }
  window.scrollTo(0, 0);
}

function setStatus(text, warn = false) {
  const el = $('status');
  el.textContent = text;
  el.className = warn ? 'status warn' : 'status';
  el.hidden = !text;
}

function showPreview(title, items, canSave) {
  $('preview-title').textContent = title;
  $('preview-list').innerHTML = items.filter(Boolean).map((i) => `<li>${i}</li>`).join('');
  $('preview-save').hidden = !canSave;
  $('preview').hidden = false;
  setStatus('');
  $('preview').scrollIntoView({ block: 'start' });
}

const names = (arr) => arr.map((t) => `«${esc(t)}»`).join(', ');
const titleList = (label, arr) =>
  arr.length ? `<details><summary>${label}: ${arr.length}</summary>${names(arr)}</details>` : '';

function previewImport(result, source) {
  const { songs, report: r } = result;
  if (!songs.length) {
    state.pending = null;
    showPreview(`Προεπισκόπηση (${source})`, ['Δεν βρέθηκαν τραγούδια.'], false);
    return;
  }
  const m = mergeIntoLibrary(state.songs, songs);
  const changes = m.added.length + m.updated.length;
  state.pending = changes ? { library: m.library, message: `✓ Αποθηκεύτηκαν: ${m.added.length} νέα, ${m.updated.length} ενημερωμένα` } : null;
  showPreview(`Προεπισκόπηση (${source})`, [
    `Τραγούδια: <b>${r.songs}</b> (χωρίς συγχορδίες: ${r.withoutChords})`,
    `Νέα: <b>${m.added.length}</b> · Ενημερωμένα: <b>${m.updated.length}</b> · Ίδια: ${m.unchanged.length}`,
    songs.length > 1 && m.notInImport.length
      ? `Στη συσκευή αλλά όχι εδώ: ${m.notInImport.length} (δεν σβήνονται) ${titleList('τίτλοι', m.notInImport)}` : '',
    r.boldSplits.length ? `Χωρίστηκαν από bold τίτλο: ${names(r.boldSplits.map((b) => b.title))}` : '',
    r.duplicatesRemoved.length ? `Διπλά (ίδιο περιεχόμενο), κρατήθηκε ένα: ${names(r.duplicatesRemoved.map((d) => d.title))}` : '',
    r.sameTitleDifferent.length
      ? `Ίδιος τίτλος, άλλο περιεχόμενο: ${r.sameTitleDifferent.map((d) => `«${esc(d.title)}» → «${esc(d.renamedTo)}»`).join(', ')}` : '',
    r.unknownTokens.count ? `Άγνωστα σύμβολα στις συγχορδίες: ${r.unknownTokens.count}` : '',
    titleList('Νέα', m.added),
    titleList('Ενημερωμένα', m.updated),
    changes ? '' : 'Δεν υπάρχει καμία αλλαγή για αποθήκευση.',
  ], changes > 0);
}

function previewRestore(backup, source) {
  const r = restoreBackup(state.songs, backup);
  const date = backup.exportedAt ? new Date(backup.exportedAt).toLocaleString('el-GR') : '—';
  state.pending = {
    library: r.library,
    settings: r.settings,
    message: `✓ Επαναφορά: ${r.replaced.length} αντικαταστάθηκαν, ${r.added.length} προστέθηκαν`,
  };
  showPreview(`Επαναφορά αντιγράφου (${source})`, [
    `Αντίγραφο της ${esc(date)}: <b>${backup.songs.length}</b> τραγούδια`,
    `Αντικαθίστανται (μαζί με τόνο live): <b>${r.replaced.length}</b> · Προστίθενται: <b>${r.added.length}</b>`,
    r.invalid ? `Άκυρες εγγραφές (αγνοούνται): ${r.invalid}` : '',
    'Όσα υπάρχουν στη συσκευή και όχι στο αντίγραφο μένουν ως έχουν.',
  ], r.replaced.length + r.added.length > 0);
}

async function savePending() {
  const p = state.pending;
  if (!p) return;
  try {
    await db.saveSongs(p.library);
    if (p.settings?.notation) {
      state.settings.notation = p.settings.notation;
      await db.saveSetting('notation', p.settings.notation);
    }
    state.songs = p.library;
    state.pending = null;
    $('preview').hidden = true;
    showImport();
    setStatus(p.message);
  } catch (err) {
    setStatus(`Η αποθήκευση απέτυχε: ${err?.message || err}`, true);
  }
}

function cancelPreview() {
  state.pending = null;
  $('preview').hidden = true;
}

async function onFile(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    const text = await file.text();
    const backup = parseBackup(text);
    if (backup) previewRestore(backup, file.name);
    else previewImport(importText(text), file.name);
  } catch (err) {
    setStatus(`Δεν διαβάστηκε το αρχείο: ${err?.message || err}`, true);
  }
}

function onPaste(e) {
  const html = e.clipboardData?.getData('text/html');
  if (!html || !hasDocHeadings(html)) return; // απλό κείμενο: μπαίνει στο πεδίο
  e.preventDefault();
  $('paste').value = '';
  previewImport(importText(htmlToMarkdown(html), { format: 'markdown' }), 'επικόλληση εγγράφου');
}

function onPasteGo() {
  const text = $('paste').value;
  if (!text.trim()) {
    setStatus('Το πεδίο επικόλλησης είναι άδειο.', true);
    return;
  }
  previewImport(importText(text, { title: $('paste-title').value }), 'επικόλληση');
}

async function setNotation(value) {
  state.settings.notation = value;
  await db.saveSetting('notation', value);
  showImport();
}

function exportBackup() {
  const data = makeBackup(state.songs, state.settings);
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = backupFileName();
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  setStatus(`✓ Αντίγραφο: ${data.songs.length} τραγούδια (${a.download})`);
}

// ---------- Εκκίνηση ----------

function bind() {
  window.addEventListener('hashchange', route);
  $('q').addEventListener('input', renderResults);
  $('q').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); openFirstResult(); }
  });
  $('results').addEventListener('click', (e) => {
    if (e.target.closest('a.res')) state.fromApp = true;
  });
  $('to-import').addEventListener('click', () => { state.fromApp = true; });
  for (const b of document.querySelectorAll('.back')) b.addEventListener('click', goHome);
  $('t-down').addEventListener('click', () => shiftKey(-1));
  $('t-up').addEventListener('click', () => shiftKey(+1));
  $('file').addEventListener('change', onFile);
  $('paste').addEventListener('paste', onPaste);
  $('paste-go').addEventListener('click', onPasteGo);
  $('preview-save').addEventListener('click', savePending);
  $('preview-cancel').addEventListener('click', cancelPreview);
  $('export').addEventListener('click', exportBackup);
  for (const b of document.querySelectorAll('.notation')) {
    b.addEventListener('click', () => setNotation(b.dataset.notation));
  }
}

async function init() {
  bind();
  try {
    state.songs = await db.loadSongs();
    Object.assign(state.settings, await db.loadSettings());
  } catch (err) {
    document.body.insertAdjacentHTML('afterbegin',
      `<p class="status warn">Η αποθήκευση της συσκευής δεν είναι διαθέσιμη: ${esc(err?.message || err)}</p>`);
  }
  db.requestPersistence();
  route();
}

init();
