// Κανονικοποίηση κειμένου για αναζήτηση και σύγκριση τίτλων.
// Αγνοεί τόνους, διαλυτικά, κεφαλαία, τελικό σίγμα, αποστρόφους και σημεία στίξης.

const COMBINING_MARKS = /[̀-ͯ]/g;
const APOSTROPHES = /['’‘`´ʼ]/g;

export function normalizeText(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(COMBINING_MARKS, '')
    .toLowerCase()
    .replace(/ς/g, 'σ')
    .replace(APOSTROPHES, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Κλειδί σύγκρισης τίτλων (διπλά, επανεισαγωγή, κατάλογος). */
export const titleKey = normalizeText;

export const hasGreek = (s) => /[Ͱ-Ͽἀ-῿]/.test(s);
