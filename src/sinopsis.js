// Sinopsis para leer en la ficha de un libro. Primero las escritas para la app, luego Open Library.
import OWN from './sinopsis.json' with { type: 'json' };
import { norm, sameAuthor } from './catalogo.js';
import { cleanTitle, lookup } from './portadas.js';
import { get, wordsOf, OL, UA } from './search.js';

const ES = /^(?:el|la|los|las|una?|y|con|por|del|al|su|sus|que|es|en|pero|cuando|lo|se|de|más|para|no|como|ha)$/, EN = /^(?:the|and|of|to|is|her|his|with|that|for|in|but|when|she|he|a|on|as)$/;
// Las fichas marcadas como españolas a veces traen el texto en otro idioma: se mira el texto.
export function languageOf(t) {
  const words = t.toLowerCase().match(/\p{L}+/gu) || [], part = (re) => words.filter((w) => re.test(w)).length / (words.length || 1);
  const own = new Set(words.filter((w) => /^(?:el|los|las|una|y|con|del|pero|más|su|al|lo|ella|hasta|es)$/.test(w))).size;
  if (part(ES) > 0.2 && own >= 2 && !/[ãõșțăîşğıœ]/i.test(t)) return 'es';
  return part(EN) > 0.2 ? 'en' : '';
}

export function clean(v) {
  return String(typeof v === 'string' ? v : v?.value || '').replace(/\r/g, '')
    .replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]+>/g, '')
    .split(/\n\s*(?:-{3,}|\*{3,}|_{3,})/)[0].replace(/\(?\[?source\]?\s*(?:\[\d+\]|\([^)]*\)|:).*$/ims, '')
    .replace(/\[([^\]]+)\](?:\([^)]*\)|\[\d+\])/g, '$1').replace(/^\s*\[\d+\]:.*$/gm, '').replace(/^#+\s*/gm, '')
    .replace(/\\([^\w\s])/g, '$1').replace(/\*+|__+/g, '').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 3000);
}

const PROMO = /edici[oó]n (?:coleccionista|limitada|especial|ilustrada)|cantos (?:tintados|pintados)|estuche|edition features/i;
// Entre varias, la que cuenta el libro sin hablar de la edición y no es ni una frase ni un tratado.
export function best(texts) {
  const score = (t) => Math.abs(Math.min(t.length, 2400) - 800) + (PROMO.test(t) ? 3000 : 0);
  return texts.filter((t) => t.length >= 80).sort((a, b) => score(a) - score(b))[0] || '';
}

export const ownSynopsis = (titles, author) => OWN.find(([who, t]) => titles.some((x) => norm(x) === norm(t)) && sameAuthor(who, author))?.[2] || '';

// { titles, author } de un libro guardado, con sus títulos en español y original.
export function subject(b) {
  const l = lookup({ ...b, isbn: '' });
  return l && { titles: l.search, author: l.author };
}

export async function findSynopsis({ titles, author }) {
  const names = titles.map(norm), who = wordsOf(author.split(',')[0]).split(' ').pop();
  const q = `author:(${who}) AND (${titles.map((t) => `title:"${wordsOf(t)}"`).join(' OR ')})`;
  const docs = (await get(`${OL}/search.json?${new URLSearchParams({ q, limit: '20', fields: 'key,title,author_name,edition_count,editions,editions.title' })}`, UA)).docs || [];
  const works = docs.filter((d) => /^\/works\/OL\d+W$/.test(d.key) && (d.author_name || []).some((a) => sameAuthor(a, author))
    && [d.title, d.editions?.docs?.[0]?.title].some((t) => names.includes(norm(cleanTitle(t))) && !/\s\/\s.*\s\/\s/.test(t)))
    .sort((a, b) => (b.edition_count || 0) - (a.edition_count || 0)).slice(0, 3);
  const texts = (await Promise.all(works.map(async (d) => {
    const [w, e] = await Promise.all([get(`${OL}${d.key}.json`, UA), get(`${OL}${d.key}/editions.json?limit=300`, UA)]);
    return [w, ...(e.entries || []).filter((x) => names.some((n) => norm(cleanTitle(x.title)).startsWith(n)))].map((x) => clean(x.description));
  }))).flat().filter(Boolean);
  for (const lang of ['es', 'en']) {
    const text = best(texts.filter((t) => languageOf(t) === lang));
    if (text) return { text, lang };
  }
  return { text: '', lang: '' };
}

const MONTH = 30 * 86400_000;
// Lo encontrado se guarda para todas las bibliotecas. Si no está en español, se vuelve a mirar al mes.
export async function synopsis(db, b, find = findSynopsis) {
  const s = subject(b);
  if (!s) return { text: '', lang: '' };
  const own = ownSynopsis(s.titles, s.author);
  if (own) return { text: own, lang: 'es' };
  const key = `${norm(s.titles[0])}|${norm(s.author)}`.slice(0, 300);
  const kept = await db.prepare('SELECT lang, body, at FROM synopses WHERE id = ?').bind(key).first();
  if (kept && (kept.lang === 'es' || kept.at > Date.now() - MONTH)) return { text: kept.body, lang: kept.lang };
  const found = await find(s).catch((e) => { if (!kept) throw e; return { text: kept.body, lang: kept.lang }; });
  await db.prepare('INSERT OR REPLACE INTO synopses VALUES (?, ?, ?, ?)').bind(key, found.lang, found.text, Date.now()).run();
  return found;
}
