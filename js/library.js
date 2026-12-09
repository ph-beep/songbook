// Βιβλιοθήκη της συσκευής: συγχώνευση εισαγωγής και αντίγραφο ασφαλείας (.json).
// Η συγχώνευση ταιριάζει με τον κανονικοποιημένο τίτλο, ενημερώνει το περιεχόμενο και ΚΡΑΤΑ
// id, τόνο live (transpose) και ταχύτητα κύλισης. Δεν σβήνει ποτέ τίποτα.

import { titleKey } from './text.js';

const CONTENT_FIELDS = ['title', 'key', 'keySource', 'chordpro', 'firstLine', 'hasChords'];
export const TRANSPOSE_MIN = -11;
export const TRANSPOSE_MAX = 11;

const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const pick = (song) => Object.fromEntries(CONTENT_FIELDS.map((f) => [f, song[f]]));
const keyOf = (s) => s.titleKey ?? titleKey(s.title);

export function mergeIntoLibrary(library, imported, now = Date.now()) {
  const result = library.map((s) => ({ ...s }));
  const index = new Map(result.map((s, i) => [keyOf(s), i]));
  const added = [];
  const updated = [];
  const unchanged = [];
  const seen = new Set();
  for (const imp of imported) {
    const k = keyOf(imp);
    seen.add(k);
    const i = index.get(k);
    if (i === undefined) {
      const song = {
        id: newId(), ...pick(imp), titleKey: k,
        transpose: 0, scrollSpeed: null, createdAt: now, updatedAt: now,
      };
      index.set(k, result.push(song) - 1);
      added.push(song.title);
      continue;
    }
    const cur = result[i];
    if (CONTENT_FIELDS.every((f) => cur[f] === imp[f])) {
      unchanged.push(cur.title);
      continue;
    }
    result[i] = { ...cur, ...pick(imp), titleKey: k, updatedAt: now };
    updated.push(cur.title);
  }
  const notInImport = result.filter((s) => !seen.has(keyOf(s))).map((s) => s.title);
  return { library: result, added, updated, unchanged, notInImport };
}

// ---------- Αντίγραφο ασφαλείας ----------

export const BACKUP_APP = 'songbook';
export const BACKUP_VERSION = 1;

export function makeBackup(library, settings = {}, now = Date.now()) {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: new Date(now).toISOString(),
    settings,
    songs: library.map(sanitize).filter(Boolean),
  };
}

export const backupFileName = (now = Date.now()) =>
  `songbook-${new Date(now).toISOString().slice(0, 10)}.backup.json`;

/** Αναγνωρίζει αρχείο αντιγράφου· null αν δεν είναι. */
export function parseBackup(text) {
  try {
    const data = JSON.parse(text);
    if (data && data.app === BACKUP_APP && Array.isArray(data.songs)) return data;
  } catch { /* όχι JSON */ }
  return null;
}

const clampTranspose = (n) => Math.max(TRANSPOSE_MIN, Math.min(TRANSPOSE_MAX, Math.trunc(Number(n) || 0)));

function sanitize(s) {
  if (!s || typeof s.title !== 'string' || typeof s.chordpro !== 'string') return null;
  return {
    id: typeof s.id === 'string' && s.id ? s.id : newId(),
    title: s.title,
    titleKey: titleKey(s.title),
    key: typeof s.key === 'string' ? s.key : null,
    keySource: s.keySource ?? null,
    chordpro: s.chordpro,
    firstLine: typeof s.firstLine === 'string' ? s.firstLine : '',
    hasChords: Boolean(s.hasChords),
    transpose: clampTranspose(s.transpose),
    scrollSpeed: typeof s.scrollSpeed === 'number' ? s.scrollSpeed : null,
    createdAt: Number(s.createdAt) || Date.now(),
    updatedAt: Number(s.updatedAt) || Date.now(),
  };
}

/**
 * Επαναφορά: τα τραγούδια του αντιγράφου αντικαθιστούν όσα έχουν τον ίδιο τίτλο
 * (μαζί με τόνο live και κύλιση) και προστίθενται τα υπόλοιπα. Δεν σβήνει τίποτα.
 */
export function restoreBackup(library, backup) {
  const result = library.map((s) => ({ ...s }));
  const index = new Map(result.map((s, i) => [keyOf(s), i]));
  const replaced = [];
  const added = [];
  let invalid = 0;
  for (const raw of backup.songs) {
    const s = sanitize(raw);
    if (!s) { invalid++; continue; }
    const i = index.get(s.titleKey);
    if (i === undefined) {
      index.set(s.titleKey, result.push(s) - 1);
      added.push(s.title);
    } else {
      result[i] = { ...s, id: result[i].id };
      replaced.push(s.title);
    }
  }
  return { library: result, replaced, added, invalid, settings: backup.settings ?? {} };
}
