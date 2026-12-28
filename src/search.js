// Busca por título, autor o ISBN. Google Books si hay clave; si no, o si no da nada, Open Library.
import { inSpanish, norm, sameAuthor, volumesTitled } from './catalogo.js';

const https = (u) => (typeof u === 'string' ? u.replace(/^http:/, 'https:') : '');

export const isbnOf = (q) => {
  const s = q.replace(/[\s-]/g, '').toUpperCase();
  return /^(\d{13}|\d{9}[\dX])$/.test(s) ? s : null;
};

// «El prisionero de Azkaban (Harry Potter 3)» → título, saga y tomo.
export function splitSaga(title) {
  const m = /^(.*?)\s*[([]([^()[\]]*?\p{L}[^()[\]]*?)[\s,;:#.-]*(?:n[.º°]*|vol(?:umen)?\.?|libro|tomo|book)?\s*(?<!\d)(\d{1,3})\s*[)\]]\s*$/iu.exec(title || '');
  return m && m[1] && !/^(edici[oó]n|edition|ed\.?)$/i.test(m[2].trim()) ? { title: m[1], saga: m[2].trim(), vol: Number(m[3]) } : { title: title || '', saga: '', vol: null };
}

export async function get(url, headers = {}) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(7000) });
  if (!r.ok) throw new Error(`${new URL(url).hostname}: ${r.status}`);
  return r.json();
}

export function fromGoogle(data) {
  return (data.items || []).map(({ volumeInfo: v = {} }) => {
    const ids = v.industryIdentifiers || [];
    return {
      ...splitSaga(v.subtitle && /\d\s*[)\]]$/.test(v.subtitle) ? `${v.title} ${v.subtitle}` : v.title),
      author: (v.authors || []).join(', '), publisher: v.publisher || '', year: (v.publishedDate || '').slice(0, 4),
      description: v.description || '',
      isbn: (ids.find((i) => i.type === 'ISBN_13') || ids.find((i) => i.type === 'ISBN_10') || {}).identifier || '',
      cover: https(v.imageLinks?.thumbnail || v.imageLinks?.smallThumbnail).replace('&edge=curl', ''),
    };
  }).filter((b) => b.title);
}

export const olCover = (id) => (id > 0 ? `https://covers.openlibrary.org/b/id/${id}-L.jpg` : '');
const year = (v) => String(v || '').match(/\d{4}/)?.[0] || '';
const plain = (v) => (typeof v === 'string' ? v : v?.value || '');

const SERIES = 'series_key,series_name,series_position';
const POSITION = /^\d{1,3}(\.\d+)?$/;
// Saga y tomo de una obra. Los tomos dobles («1-4») no cuentan.
export function seriesOf(d) {
  const i = (d.series_position || []).findIndex((p, n) => POSITION.test(p) && d.series_key?.[n] && d.series_name?.[n]);
  return i < 0 ? null : { key: d.series_key[i], name: d.series_name[i], vol: Number(d.series_position[i]) };
}
const withSeries = (b, s) => (b.saga || !s ? b : { ...b, saga: s.name, vol: s.vol });

export function fromOpenLibrary(data) {
  return (data.docs || []).map((d) => {
    const e = d.editions?.docs?.[0] || {};
    return {
      ...withSeries(splitSaga(e.title || d.title), seriesOf(d)), author: (d.author_name || []).slice(0, 2).join(', '),
      publisher: (e.publisher || [])[0] || '', year: year((e.publish_date || [])[0] || d.first_publish_year),
      description: '', isbn: (e.isbn || []).find((i) => i.length === 13) || '', cover: olCover(e.cover_i) || olCover(d.cover_i),
    };
  }).filter((b) => b.title);
}

// Ficha de una edición concreta. Las notas a veces guardan el título original con la saga y el tomo.
export function fromEdition(e, authors, isbn) {
  const own = splitSaga(e.title), src = /Source title:\s*(.*?)(?:\s*\([^()]*(?:Edition|Edici[oó]n)[^()]*\))?\s*$/m.exec(plain(e.notes));
  const noted = splitSaga(src?.[1]);
  return {
    title: own.title, saga: own.saga || noted.saga, vol: own.vol ?? noted.vol, author: authors.join(', '),
    publisher: (e.publishers || [])[0] || '', year: year(e.publish_date), description: plain(e.description), isbn, cover: olCover((e.covers || []).find((c) => c > 0)),
  };
}

export const wordsOf = (q) => q.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
export const OL = 'https://openlibrary.org', UA = { 'user-agent': 'app-libros' };
async function openLibrary(q, isbn) {
  if (isbn) {
    const [e, more, work] = await Promise.all([
      get(`${OL}/isbn/${isbn}.json`, UA).catch((x) => { if (/: 404$/.test(x.message)) return null; throw x; }),
      get(`${OL}/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`, UA).catch(() => ({})),
      get(`${OL}/search.json?${new URLSearchParams({ q: `isbn:${isbn}`, limit: '1', fields: `key,${SERIES}` })}`, UA).catch(() => ({})),
    ]);
    return e?.title ? [withSeries(fromEdition(e, (more[`ISBN:${isbn}`]?.authors || []).map((a) => a.name), isbn), seriesOf(work.docs?.[0] || {}))] : [];
  }
  const find = async (query) => fromOpenLibrary(await get(`${OL}/search.json?${new URLSearchParams({ q: query, limit: '12', fields: `key,title,author_name,cover_i,first_publish_year,${SERIES},editions,editions.title,editions.publisher,editions.publish_date,editions.isbn,editions.cover_i` })}`, UA));
  // Sin los signos que el buscador interpreta como órdenes.
  const words = wordsOf(q);
  if (!words) return [];
  const spanish = await find(`${words} language:spa`); // primero, ediciones en español
  return spanish.length ? spanish : find(words);
}

// Los tomos del catálogo salen aunque el buscador externo no los tenga o no responda.
export async function search(raw, env) {
  const mine = volumesTitled(raw);
  const found = await find(raw, env).catch((e) => { if (!mine.length) throw e; console.warn(e.message); return []; });
  return withCatalogue(mine, found.map(inSpanish));
}
export const withCatalogue = (mine, found) => [...mine.filter((m) => !found.some((b) => sameAuthor(b.author, m.author) && (norm(b.title) === norm(m.title) || (b.vol === m.vol && [m.saga, m.sagaAlt].includes(b.saga))))), ...found];

async function find(raw, env) {
  const q = raw.trim().slice(0, 200), isbn = isbnOf(q);
  if (q.length < 3) return [];
  if (env.GOOGLE_BOOKS_KEY) {
    try {
      const p = new URLSearchParams({ q: isbn ? `isbn:${isbn}` : q, maxResults: '12', printType: 'books', key: env.GOOGLE_BOOKS_KEY });
      if (!isbn) p.set('langRestrict', 'es');
      const found = fromGoogle(await get(`https://www.googleapis.com/books/v1/volumes?${p}`));
      if (found.length) return found;
    } catch (e) { console.warn(e.message); }
  }
  return openLibrary(q, isbn);
}
