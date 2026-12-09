// Τρέχει τον importer σε αρχείο της πηγής και τυπώνει ΜΟΝΟ αριθμούς και τίτλους (ποτέ στίχους).
// Το αποτέλεσμα γράφεται στο <φάκελος πηγής>/_out/, που μένει εκτός git (source/ στο .gitignore).
// Χρήση: node tools/report.mjs [αρχείο]  (χωρίς όρισμα: το .md που υπάρχει στο source/)

import fs from 'node:fs';
import path from 'node:path';
import { importText } from '../js/importer.js';
import { inferKey, transposeChordText, scanToken } from '../js/chords.js';
import { chordsOf } from '../js/chordpro.js';

const src = process.argv[2]
  ?? (fs.existsSync('source') ? fs.readdirSync('source').filter((f) => f.endsWith('.md')).sort().map((f) => path.join('source', f))[0] : undefined);
if (!src) {
  console.error('Χρήση: node tools/report.mjs <αρχείο>');
  process.exit(1);
}
const { songs, report: r } = importText(fs.readFileSync(src, 'utf8'));
const lines = (s) => s.chordpro.split('\n');

// Ακρίβεια εκτίμησης τόνου: στα τραγούδια με τόνο στην επικεφαλίδα, κρύβουμε τον τόνο και τον μαντεύουμε.
const withHeading = songs.filter((s) => s.keySource === 'heading' && s.hasChords);
const misses = withHeading
  .map((s) => ({ title: s.title, heading: s.key, inferred: inferKey(chordsOf(lines(s))) }))
  .filter((x) => x.inferred !== x.heading);

// Συγχορδίες που στο transpose 0 γράφονται αλλιώς για να είναι σωστές για τον τόνο (π.χ. A# → Bb).
const respelled = new Map();
let chordMarks = 0;
for (const s of songs) {
  for (const line of lines(s)) {
    if (line.startsWith('{')) continue;
    for (const m of line.matchAll(/\[([^\]]*)\]/g)) {
      if (!scanToken(m[1])) continue;
      chordMarks++;
      const out = transposeChordText(m[1], 0, s.key);
      if (out !== m[1]) respelled.set(`${m[1]}→${out}`, (respelled.get(`${m[1]}→${out}`) || 0) + 1);
    }
  }
}

const outDir = path.join(path.dirname(src), '_out');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'library.json'), JSON.stringify(songs, null, 2));
fs.writeFileSync(path.join(outDir, 'all.cho'), songs.map((s) => s.chordpro).join('\n{new_song}\n') + '\n');

const L = r.lines;
const out = [
  `Μορφή: ${r.format}`,
  `Ενότητες με #: ${r.sections}`,
  `Διαχωρισμοί από τον κανόνα bold: ${r.boldSplits.length}`,
  ...r.boldSplits.map((b) => `  • γρ. ${b.line}: «${b.title}» (μέσα στην «${b.inside}»)`),
  `Διπλά με ίδιο περιεχόμενο (αφαιρέθηκαν): ${r.duplicatesRemoved.length}`,
  ...r.duplicatesRemoved.map((d) => `  • «${d.title}» γρ. ${d.line} = γρ. ${d.keptLine}`),
  `Ίδιος τίτλος, άλλο περιεχόμενο (κρατήθηκαν): ${r.sameTitleDifferent.length}`,
  ...r.sameTitleDifferent.map((d) => `  • «${d.title}» γρ. ${d.firstLine} και ${d.line} → «${d.renamedTo}»`),
  `ΤΡΑΓΟΥΔΙΑ: ${r.songs}`,
  `  με συγχορδίες: ${r.songs - r.withoutChords}`,
  `  ΧΩΡΙΣ συγχορδίες (μόνο στίχοι): ${r.withoutChords}`,
  `Τόνος: από επικεφαλίδα ${r.keys.heading}, εκτίμηση ${r.keys.inferred}, χωρίς τόνο ${r.keys.none}`,
  `Εκτίμηση τόνου, έλεγχος στα ${withHeading.length} με γνωστό τόνο: σωστή σε ${withHeading.length - misses.length}`,
  ...misses.map((x) => `  • «${x.title}»: επικεφαλίδα ${x.heading}, εκτίμηση ${x.inferred}`),
  `Γραμμές συγχορδιών: ${L.chords} (πάνω από στίχο ${L.chordWithLyrics}, μόνο συγχορδίες ${L.chordOnly})`,
  `Γραμμές στίχου: ${L.lyrics}`,
  `Ετικέτες → {c:}: ${L.labels} · Επαναλήψεις → {c: xN}: ${L.repeats} · Οδηγίες με συγχορδίες: ${L.instructions}`,
  `Ασυνήθιστα tokens (κρατήθηκαν, transpose στο κομμάτι-συγχορδία): ${r.unusualTokens.count} [${r.unusualTokens.distinct.join(' ')}]`,
  `Άγνωστα tokens: ${r.unknownTokens.count}${r.unknownTokens.count ? ` [${r.unknownTokens.distinct.join(' ')}]` : ''}`,
  `Συγχορδίες: ${chordMarks}, ξαναγράφονται σωστά για τον τόνο στο transpose 0: ${[...respelled.values()].reduce((a, b) => a + b, 0)}`,
  `  ${[...respelled].map(([k, v]) => `${k} ×${v}`).join(', ')}`,
  `Γραμμές πριν την πρώτη επικεφαλίδα: ${r.preambleLines}`,
  `Έξοδος: ${path.relative(process.cwd(), outDir)}${path.sep}library.json, all.cho`,
];
console.log(out.join('\n'));
