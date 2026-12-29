// Portadas en español. Open Library suele tener la edición española en una ficha aparte de la inglesa.
import { named, norm, ofBook, sameAuthor } from './catalogo.js';
import { get, isbnOf, olCover, wordsOf, OL, UA } from './search.js';

// «Trono de cristal / Throne of Glass (Saga)» → «Trono de cristal»
export const cleanTitle = (t) => String(t || '').split(/\s*\/\s+|\s+\/\s*/)[0].replace(/\s*[([][^()[\]]*[)\]]\s*$/, '').trim();
export const FIELDS = 'key,title,author_name,cover_i,language,editions,editions.title,editions.cover_i,editions.language';

// Portadas de ediciones en español con uno de esos títulos. Un estuche («Uno / Dos / Tres») no es el libro.
export function spanishCovers(docs, titles, author) {
  const want = titles.map(norm).filter(Boolean), ids = [];
  for (const d of docs) {
    const e = d.editions?.docs?.[0], title = e?.title || d.title || '';
    if (title.split(/\s\/\s/).length > 2 || !want.includes(norm(cleanTitle(title))) || (author && !(d.author_name || []).some((a) => sameAuthor(a, author)))) continue;
    if (e?.cover_i > 0 && e.language?.includes('spa')) ids.push(e.cover_i);
    if (d.cover_i > 0 && d.language?.length === 1 && d.language[0] === 'spa') ids.push(d.cover_i);
  }
  return [...new Set(ids)];
}

const SPANISH = /^(97884|97913|978607|978612|978628|97895[068]|97896[8]|978970|978987)/;
// Qué buscar para un libro guardado, o null si es un ejemplar en otro idioma o faltan datos.
export function lookup(b) {
  const s = b.saga && named(b.saga, b.author), v = s && s.vols.find((x) => x[0] === b.vol);
  const known = v ? { es: v[1], en: v[2] } : ofBook(cleanTitle(b.title), b.author);
  const at = known?.vols ? known.vols.find((x) => x[0] === known.vol) : null;
  const es = at ? at[1] : known?.es || '', en = at ? at[2] : known?.en || '', own = cleanTitle(b.title), author = b.author || s?.author || '';
  const isbn = isbnOf(b.isbn || '');
  if (!author || !(own || es) || (isbn?.length === 13 && !SPANISH.test(isbn) && (!es || norm(es) === norm(en) || norm(own) !== norm(es)))) return null;
  // Con título español conocido, una edición titulada en inglés no vale.
  const titles = es ? [es, ...(norm(own) === norm(en) ? [] : [own])] : [own];
  return { translated: !!es && norm(es) !== norm(en), titles: titles.filter(Boolean), search: [...new Set([...titles, en])].filter(Boolean), author, own: Number(/\/id\/(\d+)-/.exec(at?.[3])?.[1]) || 0 };
}

// El buscador solo enseña una edición de cada obra: aquí se miran todas, para no perder portadas ni cambiar una que ya vale.
export function coversIn(entries, { titles, translated }) {
  const want = titles.map(norm);
  return entries.filter((e) => want.includes(norm(cleanTitle(e.title))) && (e.languages ? e.languages.some((l) => l.key === '/languages/spa') : translated))
    .flatMap((e) => (e.covers || []).filter((c) => c > 0));
}

export async function findSpanish(b) {
  const l = lookup(b);
  if (!l) return [];
  const words = wordsOf(l.author.split(',')[0]).split(' ').pop();
  const q = `author:(${words}) AND (${l.search.map((t) => `title:"${wordsOf(t)}"`).join(' OR ')}) AND language:spa`;
  const docs = (await get(`${OL}/search.json?${new URLSearchParams({ q, limit: '20', fields: FIELDS })}`, UA)).docs || [];
  const names = l.search.map(norm), works = docs.filter((d) => /^\/works\/OL\d+W$/.test(d.key) && [d.title, d.editions?.docs?.[0]?.title].some((t) => names.includes(norm(cleanTitle(t))) && !/\s\/\s.*\s\/\s/.test(t))).slice(0, 2);
  const more = await Promise.all(works.map(async (d) => coversIn((await get(`${OL}${d.key}/editions.json?limit=300`, UA)).entries || [], l)));
  const ids = [...new Set([...(l.own ? [l.own] : []), ...spanishCovers(docs, l.titles, l.author), ...more.flat()])];
  if (ids.length || !l.translated) return ids;
  // Algunas fichas no dicen el idioma: vale el título español, si no es también el original.
  const loose = (await get(`${OL}/search.json?${new URLSearchParams({ q: `author:(${words}) AND title:"${wordsOf(l.titles[0])}"`, limit: '20', fields: 'title,author_name,cover_i,language' })}`, UA)).docs || [];
  return spanishCovers(loose.filter((d) => !d.language).map((d) => ({ ...d, language: ['spa'] })), l.titles.slice(0, 1), l.author);
}

// Al mejorar la búsqueda se sube este número y se vuelven a mirar todas.
const RULES = 2;
const ID = /^https:\/\/covers\.openlibrary\.org\/b\/id\/(\d+)-/;
// Revisa unas pocas portadas guardadas, de cualquier biblioteca, y cambia las que no sean de una edición en español.
// Solo toca la portada. No mira las fotos subidas. En «was» queda la anterior.
export async function reviewCovers(db, limit = 6, find = findSpanish) {
  const { results } = await db.prepare(`SELECT b.lib, b.id, b.data, s.name AS saga, s.author AS writer FROM books b
    LEFT JOIN sagas s ON s.lib = b.lib AND s.id = json_extract(b.data, '$.sagaId') LEFT JOIN cover_checks c ON c.lib = b.lib AND c.id = b.id
    WHERE json_extract(b.data, '$.cover') LIKE 'https://covers.openlibrary.org/%' AND c.cover IS NOT '${RULES} ' || json_extract(b.data, '$.cover') ORDER BY random() LIMIT ?`).bind(limit).all();
  let changed = 0;
  const one = async (row) => {
    const b = JSON.parse(row.data), ids = await find({ ...b, author: b.author || row.writer, saga: row.saga });
    const now = Number(ID.exec(b.cover)?.[1]), next = ids.length && !ids.includes(now) ? olCover(ids[0]) : b.cover;
    const jobs = [db.prepare('INSERT INTO cover_checks VALUES (?, ?, ?, ?) ON CONFLICT (lib, id) DO UPDATE SET cover = excluded.cover, was = COALESCE(excluded.was, was)').bind(row.lib, row.id, `${RULES} ${next}`, next === b.cover ? null : b.cover)];
    if (next !== b.cover) {
      jobs.unshift(db.prepare("UPDATE books SET data = json_set(data, '$.cover', ?1) WHERE lib = ?2 AND id = ?3 AND json_extract(data, '$.cover') = ?4").bind(next, row.lib, row.id, b.cover));
      changed += 1;
    }
    await db.batch(jobs);
  };
  // Si Open Library no responde, el libro queda pendiente para la siguiente vez.
  for (let i = 0; i < results.length; i += 2) await Promise.all(results.slice(i, i + 2).map((r) => one(r).catch((e) => console.warn(`portadas: ${e.message}`))));
  return { seen: results.length, changed };
}
