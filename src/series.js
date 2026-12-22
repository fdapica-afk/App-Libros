// Tomos de una saga según Open Library, con los títulos en español cuando los hay.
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

export async function series(params) {
  const p = (k) => (params.get(k) || '').trim().slice(0, 200), vol = p('vol') === '' ? null : Number(p('vol'));
  const s = await find({ isbn: p('isbn'), title: p('title'), author: p('author'), saga: p('saga'), vol });
  if (!s || !/^OL\d+L$/.test(s.key)) return { name: null, volumes: [] };
  const [all, spanish] = await Promise.all([
    docs(`series_key:${s.key}`, 'key,title,author_name,edition_count,cover_i,series_key,series_position', 200),
    docs(`series_key:${s.key} language:spa`, 'key,editions,editions.title,editions.cover_i', 200),
  ]);
  return { name: s.name, volumes: volumesOf(s.key, all, spanish) };
}
