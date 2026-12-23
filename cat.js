// Gleiche Sortierung wie die Android-App (Categorizer.kt)
import { CATS, DICT, STOP } from './cat-data.js';

export function normalize(s) {
  return s.toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss')
    .replace(/[éè]/g, 'e').replace(/î/g, 'i').replace(/â/g, 'a').replace(/-/g, '')
    .replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
}
const KW = [];
for (const [cat, words] of Object.entries(DICT)) for (const raw of words) {
  const exact = raw.startsWith('=');
  KW.push({ text: normalize(raw.replace(/^=/, '')), exact, cat });
}
const STOPS = new Set(STOP);
function variants(w) {
  const out = [w];
  for (const s of ['nen', 'en', 'er', 'n', 's', 'e']) if (w.length > s.length + 2 && w.endsWith(s)) out.push(w.slice(0, -s.length));
  return [...new Set(out)];
}
const hits = (v) => KW.filter(k => k.exact ? v === k.text : v.endsWith(k.text));

export function categorize(name) {
  const words = normalize(name).split(' ').filter(w => w && !STOPS.has(w));
  if (!words.length) return 'SONSTIGES';
  if (words.some(w => w === 'tk' || w.startsWith('tiefkuhl') || w === 'gefroren')) return 'TIEFKUEHL';
  let best = null;
  words.forEach((w, i) => variants(w).forEach(v => hits(v).forEach(k => {
    if (!best || k.text.length > best.text.length || (k.text.length === best.text.length && i === words.length - 1)) best = k;
  })));
  const lastHit = variants(words[words.length - 1]).flatMap(hits).sort((a, b) => b.text.length - a.text.length)[0];
  if (words.length > 1 && lastHit) return lastHit.cat;
  return best ? best.cat : 'SONSTIGES';
}

/** "3x Milch" -> [3, "Milch"] */
export function qty(name) {
  const m = /^\s*(\d{1,3})\s*[x×]\s+(.+)$/i.exec(name);
  return m ? [Math.max(1, +m[1]), m[2].trim()] : [1, name];
}
export const itemKey = (name) => normalize(qty(name)[1]);
export { CATS };
