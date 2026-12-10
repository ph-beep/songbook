// Η εφαρμογή: αναζήτηση → τραγούδι → εισαγωγή/ρυθμίσεις → κατάλογος. Όλα μένουν στη συσκευή.

import { importText } from './importer.js';
import { importPastedSong, cleanedFieldText } from './paste.js';
import { buildCatalogView, parseLiveList, toggleLive, searchUrl } from './catalog.js';
import {
  mergeIntoLibrary, makeBackup, parseBackup, restoreBackup, backupFileName, TRANSPOSE_MIN, TRANSPOSE_MAX,
} from './library.js';
import { searchSongs } from './search.js';
import { renderSong, displayChord } from './render.js';
import { liveKeys } from './chords.js';
import * as db from './db.js';

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const CATALOG_URL = 'catalogs/stokas.json';

const state = {
  songs: [],
  settings: { notation: 'latin', live: [] }, // live: τίτλοι που παίζονται live (μόνο στη συσκευή)
  current: null,
  pending: null, // προεπισκόπηση εισαγωγής που περιμένει «Αποθήκευση»
  fromApp: false, // ήρθαμε με πλοήγηση μέσα στην εφαρμογή (άρα το «πίσω» μένει μέσα)
  catalog: null,
  catFilter: 'missing',
  returnTo: null, // 'catalog': το «πίσω» και η αποθήκευση γυρίζουν στον κατάλογο
  addTitle: null, // «Προσθήκη» από τον κατάλογο: τίτλος για την επικόλληση
  catScroll: null,
  catMessage: '',
};

const notation = () => state.settings.notation;
const keyLabel = (k) => (k ? displayChord(k, { notation: notation() }) : '');

// ---------- Πλοήγηση ----------

function showView(name) {
  for (const v of ['search', 'song', 'import', 'catalog']) $(`view-${v}`).hidden = v !== name;
}

function route() {
  const m = /^#\/song\/(.+)$/.exec(location.hash);
  if (m) showSong(decodeURIComponent(m[1]));
  else if (location.hash === '#/import') showImport();
  else if (location.hash === '#/catalog') showCatalog();
  else showSearch();
}

/** «Πίσω» από τραγούδι ή εισαγωγή: στον κατάλογο αν ήρθαμε από εκεί, αλλιώς στην αναζήτηση. */
function goBack() {
  if (state.returnTo === 'catalog') {
    state.returnTo = null;
    history.back();
  } else {
    goHome();
  }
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
  if (state.addTitle !== null) {
    // «Προσθήκη» από τον κατάλογο: έτοιμος τίτλος, άδειο πεδίο, κατευθείαν στην επικόλληση.
    cancelPreview();
    setStatus('');
    $('paste-title').value = state.addTitle;
    $('paste').value = '';
    state.addTitle = null;
    $('paste-section').scrollIntoView({ block: 'start' });
    $('paste').focus({ preventScroll: true });
    return;
  }
  window.scrollTo(0, 0);
}

function setStatus(text, warn = false) {
  const el = $('status');
  el.textContent = text;
  el.className = warn ? 'status warn' : 'status';
  el.hidden = !text;
}

function showPreview(title, items, canSave, song = null) {
  $('preview-title').textContent = title;
  $('preview-list').innerHTML = items.filter(Boolean).map((i) => `<li>${i}</li>`).join('');
  $('preview-save').hidden = !canSave;
  // Ένα τραγούδι από επικόλληση: φαίνεται όπως θα εμφανίζεται, για έλεγχο της στοίχισης.
  const box = $('preview-song');
  box.innerHTML = song ? renderSong(song.chordpro, { shift: 0, key: song.key, notation: notation() }) : '';
  box.hidden = !song;
  $('preview').hidden = false;
  setStatus('');
  $('preview').scrollIntoView({ block: 'start' });
}

const names = (arr) => arr.map((t) => `«${esc(t)}»`).join(', ');
const titleList = (label, arr) =>
  arr.length ? `<details><summary>${label}: ${arr.length}</summary>${names(arr)}</details>` : '';

function previewImport(result, source, notes = [], render = false) {
  const { songs, report: r } = result;
  if (!songs.length) {
    state.pending = null;
    showPreview(`Προεπισκόπηση (${source})`, [...notes, 'Δεν βρέθηκαν τραγούδια.'], false);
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
    ...notes,
    changes ? '' : 'Δεν υπάρχει καμία αλλαγή για αποθήκευση.',
  ], changes > 0, render && songs.length === 1 ? songs[0] : null);
}

function previewRestore(backup, source) {
  const r = restoreBackup(state.songs, backup);
  const date = backup.exportedAt ? new Date(backup.exportedAt).toLocaleString('el-GR') : '—';
  state.pending = {
    library: r.library,
    settings: r.settings,
    message: `✓ Επαναφορά: ${r.replaced.length} αντικαταστάθηκαν, ${r.added.length} προστέθηκαν`,
  };
  const live = Array.isArray(r.settings.live) ? r.settings.live.length : null;
  showPreview(`Επαναφορά αντιγράφου (${source})`, [
    `Αντίγραφο της ${esc(date)}: <b>${backup.songs.length}</b> τραγούδια`,
    `Αντικαθίστανται (μαζί με τόνο live): <b>${r.replaced.length}</b> · Προστίθενται: <b>${r.added.length}</b>`,
    live !== null ? `Λίστα live: ${live} τίτλοι (αντικαθιστά την τωρινή)` : '',
    r.invalid ? `Άκυρες εγγραφές (αγνοούνται): ${r.invalid}` : '',
    'Όσα υπάρχουν στη συσκευή και όχι στο αντίγραφο μένουν ως έχουν.',
  ], r.replaced.length + r.added.length > 0 || live !== null);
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
    if (Array.isArray(p.settings?.live)) {
      state.settings.live = parseLiveList(p.settings.live.filter((t) => typeof t === 'string').join('\n'));
      await db.saveSetting('live', state.settings.live);
    }
    state.songs = p.library;
    state.pending = null;
    $('preview').hidden = true;
    if (state.returnTo === 'catalog') {
      // Προσθήκη από τον κατάλογο: πίσω εκεί, όπου το τραγούδι δείχνει πια ✓.
      state.catMessage = p.message;
      state.returnTo = null;
      history.back();
      return;
    }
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

function onPasteGo() {
  const text = $('paste').value;
  if (!text.trim()) {
    setStatus('Το πεδίο επικόλλησης είναι άδειο.', true);
    return;
  }
  const result = importPastedSong(text, { title: $('paste-title').value });
  const c = result.clean;
  // Το καθαρισμένο κείμενο μένει στο πεδίο, για διόρθωση και νέα προεπισκόπηση.
  $('paste').value = cleanedFieldText(c);
  if (!$('paste-title').value.trim() && result.songs[0]) $('paste-title').value = result.songs[0].title;
  const key = result.songs[0]?.key;
  const notes = [
    c.removed ? `Αφαιρέθηκαν ${c.removed} γραμμές του site` : '',
    c.capo && c.key && key ? `Μεταφέρθηκε από Capo ${c.capo} (${esc(keyLabel(c.key))} → ${esc(keyLabel(key))})` : '',
    c.capo && !(c.key && key) ? `Μεταφέρθηκε από Capo ${c.capo}` : '',
    !c.capo && c.key && key ? `Τόνος από το site: ${esc(keyLabel(key))}` : '',
  ];
  previewImport(result, 'επικόλληση', notes, true);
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

// ---------- Κατάλογος ----------

async function loadCatalog() {
  if (state.catalog) return state.catalog;
  const res = await fetch(CATALOG_URL, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  state.catalog = await res.json();
  return state.catalog;
}

function setCatStatus(text, warn = false) {
  const el = $('cat-status');
  el.textContent = text;
  el.className = warn ? 'status warn' : 'status';
  el.hidden = !text;
}

async function showCatalog() {
  showView('catalog');
  state.returnTo = null;
  $('q').blur();
  try {
    await loadCatalog();
  } catch (err) {
    $('cat-list').innerHTML = '';
    setCatStatus(`Ο κατάλογος δεν φορτώθηκε: ${err?.message || err}`, true);
    return;
  }
  setCatStatus(state.catMessage);
  state.catMessage = '';
  renderCatalog();
  window.scrollTo(0, state.catScroll ?? 0);
  state.catScroll = null;
}

function catRow(e, showAlbum) {
  const sub = [
    showAlbum && e.album ? e.album : '',
    showAlbum && e.year ? String(e.year) : '',
    e.inCatalog === false ? 'εκτός δισκογραφίας' : '',
  ].filter(Boolean).join(' · ');
  const text = `<span class="cat-title">${esc(e.title)}</span>${sub ? `<span class="cat-sub">${esc(sub)}</span>` : ''}`;
  const star = `<button type="button" class="star${e.live ? ' on' : ''}" data-live="${esc(e.title)}" `
    + `aria-pressed="${e.live}" aria-label="Παίζεται live">★</button>`;
  const rest = e.song
    ? `<a class="cat-main" href="#/song/${encodeURIComponent(e.song.id)}">${text}</a><span class="cat-ok" aria-label="υπάρχει">✓</span>`
    : `<div class="cat-main">${text}</div>`
      + `<a class="btn icon" href="${esc(searchUrl(e.title, state.catalog.search))}" target="_blank" rel="noopener" `
      + 'aria-label="Αναζήτηση στο Google">🔍</a>'
      + `<button type="button" class="btn icon" data-add="${esc(e.title)}" aria-label="Προσθήκη">+</button>`;
  return `<li class="cat-row${e.song ? ' have' : ''}">${star}${rest}</li>`;
}

function renderCatalog() {
  const v = buildCatalogView(state.catalog, state.songs, state.settings.live);
  const missingOnly = state.catFilter === 'missing';
  $('catalog-name').textContent = state.catalog.name || 'Κατάλογος';
  const s = v.summary;
  $('cat-summary').textContent = `Δισκογραφία: ${s.total} τραγούδια · υπάρχουν ${s.have} · λείπουν ${s.missing}`;
  for (const b of document.querySelectorAll('.cat-filter')) {
    b.setAttribute('aria-checked', String(b.dataset.filter === state.catFilter));
  }
  const live = missingOnly ? v.live.filter((e) => !e.song) : v.live;
  let html = `<h2 class="cat-h">Παίζεται live${missingOnly ? ': λείπουν' : ''} <span>${live.length}</span></h2>`;
  html += live.length
    ? `<ul class="cat">${live.map((e) => catRow(e, true)).join('')}</ul>`
    : `<p class="hint">${state.settings.live.length ? 'Όλα τα live υπάρχουν ✓' : 'Η λίστα live είναι άδεια: φόρτωσέ τη στο κάτω μέρος.'}</p>`;
  for (const a of v.albums) {
    const tracks = missingOnly ? a.tracks.filter((t) => !t.song) : a.tracks;
    if (!tracks.length) continue;
    const have = a.tracks.filter((t) => t.song).length;
    const meta = [a.artist, a.year].filter(Boolean).join(' · ');
    html += `<h2 class="cat-h">${esc(a.title)} <span>${esc(meta)} · ${have}/${a.tracks.length}</span></h2>`
      + `<ul class="cat">${tracks.map((t) => catRow(t, false)).join('')}</ul>`;
  }
  if (missingOnly && !s.missing) html += '<p class="hint">Δεν λείπει κανένα τραγούδι της δισκογραφίας ✓</p>';
  $('cat-list').innerHTML = html;
  $('live-count').textContent = String(state.settings.live.length);
  const um = $('cat-unmatched');
  um.hidden = !v.unmatched.length;
  um.innerHTML = `<summary>Στη βιβλιοθήκη αλλά όχι στον κατάλογο (${v.unmatched.length})</summary>`
    + `<p class="hint">${names(v.unmatched)}</p>`;
}

async function saveLive(list, message) {
  state.settings.live = list;
  await db.saveSetting('live', list);
  $('live-text').value = list.join('\n');
  renderCatalog();
  if (message) setCatStatus(message);
}

async function onCatalogClick(e) {
  const star = e.target.closest('[data-live]');
  if (star) {
    await saveLive(toggleLive(state.settings.live, star.dataset.live));
    return;
  }
  const add = e.target.closest('[data-add]');
  if (add) {
    state.catScroll = window.scrollY;
    state.addTitle = add.dataset.add;
    state.returnTo = 'catalog';
    location.hash = '#/import';
    return;
  }
  if (e.target.closest('a.cat-main')) {
    state.catScroll = window.scrollY;
    state.returnTo = 'catalog';
  }
}

async function onLiveFile(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    const list = parseLiveList(await file.text());
    await saveLive(list, `✓ Λίστα live από «${file.name}»: ${list.length} τίτλοι`);
  } catch (err) {
    setCatStatus(`Δεν διαβάστηκε το αρχείο: ${err?.message || err}`, true);
  }
}

function catalogBack() {
  if (state.fromApp) history.back();
  else location.replace('#/import');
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
  $('to-catalog').addEventListener('click', () => { state.fromApp = true; });
  for (const b of document.querySelectorAll('.back')) b.addEventListener('click', goBack);
  $('catalog-back').addEventListener('click', catalogBack);
  $('cat-list').addEventListener('click', onCatalogClick);
  for (const b of document.querySelectorAll('.cat-filter')) {
    b.addEventListener('click', () => { state.catFilter = b.dataset.filter; setCatStatus(''); renderCatalog(); });
  }
  $('live-box').addEventListener('toggle', () => { $('live-text').value = state.settings.live.join('\n'); });
  $('live-save').addEventListener('click', () => {
    const list = parseLiveList($('live-text').value);
    saveLive(list, `✓ Λίστα live: ${list.length} τίτλοι`);
  });
  $('live-file').addEventListener('change', onLiveFile);
  $('t-down').addEventListener('click', () => shiftKey(-1));
  $('t-up').addEventListener('click', () => shiftKey(+1));
  $('file').addEventListener('change', onFile);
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
    if (!Array.isArray(state.settings.live)) state.settings.live = [];
  } catch (err) {
    document.body.insertAdjacentHTML('afterbegin',
      `<p class="status warn">Η αποθήκευση της συσκευής δεν είναι διαθέσιμη: ${esc(err?.message || err)}</p>`);
  }
  db.requestPersistence();
  route();
}

init();
