// Επικόλληση ολόκληρου του Google Doc: μετατρέπει το text/html του προχείρου σε Markdown.
// <h1>/<h2> → νέο τραγούδι («# …»), το bold διατηρείται («**…**»), τα κενά μένουν ακριβώς ως έχουν.
// Μιμείται την εξαγωγή Markdown του Google Docs (κενή γραμμή μετά από κάθε παράγραφο),
// ώστε η επικόλληση και το αρχείο .md να δίνουν το ίδιο αποτέλεσμα.
// Καθαρό JavaScript χωρίς DOM, ώστε να ελέγχεται και με tests στο Node.

const BLOCK = new Set([
  'p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'ul', 'ol', 'table', 'thead', 'tbody', 'tfoot',
  'tr', 'td', 'th', 'blockquote', 'pre', 'section', 'article', 'header', 'footer', 'dl', 'dt', 'dd', 'figure',
]);
const SKIP = new Set(['style', 'script', 'head', 'title', 'template', 'noscript']);
const VOID = new Set(['br', 'img', 'meta', 'link', 'hr', 'input', 'col', 'wbr', 'area', 'base', 'source']);
const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“',
  rdquo: '”', hellip: '…', ndash: '–', mdash: '—', laquo: '«', raquo: '»', middot: '·',
};
const TOKEN = /<!--[\s\S]*?-->|<![^>]*>|<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|([^<]+)|</g;

function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

// Ό,τι θα έκανε escape και η εξαγωγή Markdown· ο importer το αναιρεί πριν μετρήσει στήλες.
const escapeMd = (s) => s.replace(/[\\*_#[\]{}]/g, '\\$&');

function fontWeight(attrs) {
  const m = /font-weight\s*:\s*([a-z0-9]+)/i.exec(attrs);
  if (!m) return null;
  const v = m[1].toLowerCase();
  if (v === 'bold' || v === 'bolder') return true;
  if (v === 'normal' || v === 'lighter') return false;
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n >= 600 : null;
}

/** Το πρόχειρο περιέχει έγγραφο με επικεφαλίδες (άρα πολλά τραγούδια); */
export const hasDocHeadings = (html) => /<h[12][\s>]/i.test(html || '');

export function htmlToMarkdown(html) {
  const out = [];
  const stack = []; // { tag, bold, heading }
  let runs = []; // τρέχουσα γραμμή: [{ text, bold, heading }]
  let skip = 0;

  const isBold = () => (stack.length ? stack[stack.length - 1].bold : false);
  const inHeading = () => stack.some((e) => e.heading);

  const render = () => {
    if (runs.some((r) => r.heading)) return '# ' + escapeMd(runs.map((r) => r.text).join('')).trim();
    const merged = [];
    for (const r of runs) {
      const last = merged[merged.length - 1];
      if (last && last.bold === r.bold) last.text += r.text;
      else merged.push({ ...r });
    }
    return merged
      .map((r) => {
        if (!r.bold || !r.text.trim()) return escapeMd(r.text);
        const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(r.text);
        return `${lead}**${escapeMd(core)}**${trail}`;
      })
      .join('');
  };
  const emitLine = () => {
    out.push(render());
    runs = [];
  };
  const endBlock = () => {
    if (runs.length) emitLine();
    if (out.length && out[out.length - 1] !== '') out.push('');
  };

  for (const m of String(html || '').matchAll(TOKEN)) {
    const [all, close, tagName, attrs = '', text] = m;
    if (!tagName) {
      if (text === undefined && all !== '<') continue; // σχόλιο, doctype
      if (skip) continue;
      const t = decode(text ?? '<');
      if (/^\s*$/.test(t) && t.includes('\n')) continue; // κενά μορφοποίησης του HTML
      t.split('\n').forEach((part, i) => {
        if (i > 0) emitLine();
        if (part) runs.push({ text: part, bold: isBold(), heading: inHeading() });
      });
      continue;
    }
    const tag = tagName.toLowerCase();
    if (SKIP.has(tag)) {
      if (close) skip = Math.max(0, skip - 1);
      else if (!/\/\s*$/.test(attrs)) skip++;
      continue;
    }
    if (skip) continue;
    if (tag === 'br') { emitLine(); continue; }
    if (tag === 'hr') { endBlock(); continue; }
    if (VOID.has(tag)) continue;
    if (close) {
      const i = stack.findLastIndex((e) => e.tag === tag);
      if (i >= 0) stack.length = i;
      if (BLOCK.has(tag)) endBlock();
      continue;
    }
    if (BLOCK.has(tag)) endBlock();
    const fw = fontWeight(attrs);
    const bold = tag === 'b' || tag === 'strong' ? (fw ?? true) : (fw ?? isBold());
    stack.push({ tag, bold, heading: tag === 'h1' || tag === 'h2' });
  }
  endBlock();
  // Πολλές κενές γραμμές στη σειρά → μία (όπως τις μετρά και ο importer).
  const lines = out.filter((l, i) => l !== '' || (i > 0 && out[i - 1] !== ''));
  while (lines.length && lines[0] === '') lines.shift();
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  return lines.join('\n');
}
