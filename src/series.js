// Tomos de una saga según Open Library, con los títulos en español cuando los hay.
import { byKey, matching, named, norm, ofBook, sameAuthor, sameName } from './catalogo.js';
import { get, isbnOf, seriesOf, wordsOf, olCover, OL, UA } from './search.js';

const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
// «Trono de cristal / Throne of Glass (Saga)» → «Trono de cristal»
export const cleanTitle = (t) => String(t || '').split(/\s*\/\s+|\s+\/\s*/)[0].replace(/\s*[([][^()[\]]*[)\]]\s*$/, '').trim();

const docs = async (q, fields, limit) => (await get(`${OL}/search.json?${new URLSearchParams({ q, limit: String(limit), fields })}`, UA)).docs || [];

export function volumesOf(key, all, spanish) {
  const es = new Map(spanish.map((d) => [d.key, d.editions?.docs?.[0]])), best = new Map();
  for (const d of all) {
    const i = (d.series_key || []).indexOf(key), p = d.series_position?.[i];
    if (i < 0 || !/^\d{1,3}(\.\d+)?$/.test(p || '')) continue;
    const vol = Number(p), prev = best.get(vol);
    if (!prev || (d.edition_count || 0) > (prev.edition_count || 0)) best.set(vol, d);
  }
  // Un mismo título en varios tomos suele ser el nombre de la saga: mejor el original.
  const uses = new Map();
  for (const d of best.values()) { const t = fold(cleanTitle(es.get(d.key)?.title)); uses.set(t, (uses.get(t) || 0) + 1); }
  return [...best].sort((a, b) => a[0] - b[0]).map(([vol, d]) => {
    const e = es.get(d.key), given = cleanTitle(e?.title), local = uses.get(fold(given)) > 1 ? '' : given;
    return { vol, title: local || cleanTitle(d.title), translated: !!local, author: (d.author_name || []).slice(0, 2).join(', '), cover: olCover(e?.cover_i) || olCover(d.cover_i) };
  });
}

// Se busca por ISBN, luego por título y autor (el tomo debe cuadrar) y por último por el nombre de la saga.
async function find({ isbn, title, author, saga, vol }) {
  const F = 'key,title,author_name,series_key,series_name,series_position';
  const fits = (d) => { const s = seriesOf(d); return s && (vol === null || s.vol === vol) ? s : null; };
  const code = isbnOf(isbn);
  if (code) for (const d of await docs(`isbn:${code}`, F, 1)) if (fits(d)) return fits(d);
  if (title && author) for (const d of await docs(wordsOf(`${title} ${author}`), F, 5)) if (fits(d)) return fits(d);
  if (saga) for (const d of await docs(`series_name:"${wordsOf(saga)}"`, F, 20)) {
    const i = (d.series_name || []).findIndex((n) => fold(n) === fold(saga));
    const sameAuthor = !author || (d.author_name || []).some((a) => fold(a).split(/\s+/).pop() === fold(author.split(',')[0]).split(/\s+/).pop());
    if (i >= 0 && sameAuthor) return { key: d.series_key[i], name: d.series_name[i] };
  }
  return null;
}

// Tomos de una saga del catálogo, con las portadas (y los tomos que falten) de Open Library.
export function merge(s, all, spanish) {
  const es = new Map(spanish.map((d) => [d.key, d.editions?.docs?.[0]])), ids = {};
  for (const d of all) (d.series_name || []).forEach((n, i) => { if (sameName(n, s.alt || s.name) && d.series_key?.[i]) ids[d.series_key[i]] = (ids[d.series_key[i]] || 0) + 1; });
  const key = Object.keys(ids).sort((a, b) => ids[b] - ids[a])[0], more = key ? volumesOf(key, all, spanish) : [];
  const mine = s.vols.map(([vol, t, original, own]) => {
    const names = [norm(t), norm(original)].filter(Boolean), at = more.find((m) => m.vol === vol);
    const d = all.find((x) => names.includes(norm(cleanTitle(x.title))) || names.includes(norm(cleanTitle(es.get(x.key)?.title)))), e = d && es.get(d.key);
    return { vol, title: t || (at?.translated && at.title) || original, translated: !!(t || at?.translated), author: s.author, cover: olCover(e?.cover_i) || olCover(d?.cover_i) || at?.cover || own || '' };
  });
  const extra = more.filter((m) => Number.isInteger(m.vol) && m.vol > 0 && !s.skip?.includes(m.vol) && !mine.some((v) => v.vol === m.vol || norm(v.title) === norm(m.title)));
  return [...mine, ...extra].sort((a, b) => a.vol - b.vol);
}

async function fromCatalogue(s) {
  const phrase = (t) => `"${wordsOf(t)}"`, any = new Set([`series_name:${phrase(s.alt || s.name)}`]);
  for (const [, t, original] of s.vols) for (const x of [original || t, t]) if (x && [...any].join(' OR ').length < 1500) any.add(`title:${phrase(x)}`);
  const q = `author:(${wordsOf(s.author).split(' ').pop()}) AND (${[...any].join(' OR ')})`;
  const [all, spanish] = await Promise.all([
    docs(q, 'key,title,author_name,edition_count,cover_i,series_key,series_name,series_position', 100).catch(() => []),
    docs(`${q} AND language:spa`, 'key,editions,editions.title,editions.cover_i', 100).catch(() => []),
  ]);
  return { name: s.name, alt: s.alt, volumes: merge(s, all, spanish) };
}

export async function series(params) {
  const p = (k) => (params.get(k) || '').trim().slice(0, 200), vol = p('vol') === '' ? null : Number(p('vol'));
  // Una saga guardada con su nombre o con el original; si no, la del libro, si el tomo cuadra.
  const book = p('title') && ofBook(p('title'), p('author'));
  const known = p('key') ? byKey(p('key')) : (p('saga') && named(p('saga'), p('author'))) || (book && (vol === null || book.vol === vol) ? book : null);
  if (known) return fromCatalogue(known);
  const given = /^OL\d+L$/.test(p('key')) ? { key: p('key'), name: null } : null;
  const s = given || await find({ isbn: p('isbn'), title: p('title'), author: p('author'), saga: p('saga'), vol });
  if (!s || !/^OL\d+L$/.test(s.key)) return { name: null, volumes: [] };
  const [all, spanish] = await Promise.all([
    docs(`series_key:${s.key}`, 'key,title,author_name,edition_count,cover_i,series_key,series_name,series_position', 200),
    docs(`series_key:${s.key} language:spa`, 'key,editions,editions.title,editions.cover_i', 200),
  ]);
  const at = all[0]?.series_key?.indexOf(s.key) ?? -1;
  return { name: s.name || all[0]?.series_name?.[at] || null, volumes: volumesOf(s.key, all, spanish) };
}

// Sagas que encajan con lo escrito. El nombre suele estar en inglés, así que también valen las sagas
// a las que pertenecen los libros encontrados: «canción de hielo y fuego» → A Song of Ice and Fire.
export function sagasIn(named, free) {
  const out = new Map();
  const add = (docs, byName) => docs.forEach((d, at) => (d.series_key || []).forEach((key, i) => {
    if (!d.series_name?.[i] || !/^\d{1,3}(\.\d+)?$/.test(d.series_position?.[i] || '')) return;
    const s = out.get(key) || { key, name: d.series_name[i], author: (d.author_name || [])[0] || '', named: byName, hits: 0, at };
    s.hits += 1;
    out.set(key, s);
  }));
  add(named, true);
  add(free, false);
  return [...out.values()].filter((s) => s.named || s.hits > 1 || s.at < 3)
    .sort((a, b) => b.named - a.named || b.hits - a.hits || a.at - b.at).slice(0, 3).map(({ key, name, author }) => ({ key, name, author }));
}

export async function searchSagas(raw) {
  const q = wordsOf(raw.slice(0, 200));
  if (q.length < 3 || isbnOf(raw)) return [];
  const mine = matching(raw);
  const F = 'key,author_name,series_key,series_name,series_position';
  const [byName, free] = await Promise.all([docs(`series_name:(${q.toLowerCase().split(' ').join(' AND ')})`, F, 30).catch(() => []), docs(q.toLowerCase(), F, 30).catch(() => [])]);
  return [...mine, ...sagasIn(byName, mine.length ? [] : free).filter((s) => !mine.some((m) => (sameName(m.alt, s.name) || sameName(m.name, s.name)) && (!s.author || sameAuthor(m.author, s.author))))]
    .slice(0, 4).map(({ key, name, author, alt }) => ({ key, name, author, alt: alt || '' }));
}
