// Portadas en español. Open Library suele tener la edición española en una ficha aparte de la inglesa.
import { named, norm, ofBook, sameAuthor } from './catalogo.js';
import TITLES from './titulos.json' with { type: 'json' };
import KNOWN from './portadas-es.json' with { type: 'json' };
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

// Libros sueltos muy leídos, con su título en español y el original.
const alone = (b) => { const t = norm(cleanTitle(b.title)), x = t && TITLES.find(([a, es, en]) => (norm(es) === t || norm(en) === t) && sameAuthor(a, b.author)); return x ? { es: x[1], en: x[2] } : null; };

const SPANISH = /^(97884|97913|978607|978612|978628|97895[068]|97896[8]|978970|978987)/;
// Qué buscar para un libro guardado, o null si es un ejemplar en otro idioma o faltan datos.
export function lookup(b) {
  const s = b.saga && named(b.saga, b.author), v = s && s.vols.find((x) => x[0] === b.vol);
  const known = v ? { es: v[1], en: v[2] } : ofBook(cleanTitle(b.title), b.author) || alone(b);
  const at = known?.vols ? known.vols.find((x) => x[0] === known.vol) : null;
  const es = at ? at[1] : known?.es || '', en = at ? at[2] : known?.en || '', own = cleanTitle(b.title), author = b.author || s?.author || '';
  const isbn = isbnOf(b.isbn || '');
  if (!author || !(own || es) || (isbn?.length === 13 && !SPANISH.test(isbn) && (!es || norm(es) === norm(en) || norm(own) !== norm(es)))) return null;
  // Con título español conocido, una edición titulada en inglés no vale.
  const titles = es ? [es, ...(norm(own) === norm(en) ? [] : [own])] : [own];
  return { translated: !!es && norm(es) !== norm(en), titles: titles.filter(Boolean), search: [...new Set([...titles, en])].filter(Boolean), author, en, own: Number(/\/id\/(\d+)-/.exec(at?.[3])?.[1]) || 0 };
}

// El buscador solo enseña una edición de cada obra: aquí se miran todas, para no perder portadas ni cambiar una que ya vale.
export function coversIn(entries, { titles, translated }) {
  const want = titles.map(norm);
  return entries.filter((e) => want.includes(norm(cleanTitle(e.title))) && (e.languages ? e.languages.some((l) => l.key === '/languages/spa') : translated))
    .flatMap((e) => (e.covers || []).filter((c) => c > 0));
}

// Una portada es el número que tiene en Open Library o el código del libro en Google Books.
export const coverUrl = (id) => (typeof id === 'number' ? olCover(id) : id ? `https://books.google.com/books/content?${id.startsWith('ISBN') ? 'vid' : 'id'}=${id}&printsec=frontcover&img=1&zoom=1&fife=w400` : '');
// Portadas ya buscadas de las sagas de extras.json: no hace falta preguntar otra vez.
export const known = (l) => KNOWN.find(([t, a]) => l.titles.some((x) => norm(x) === norm(t)) && sameAuthor(a, l.author))?.[2] || [];

// El título de las ediciones en español cuando ninguna se llama como el libro guardado.
export function titleIn(entries, own) {
  const all = entries.filter((e) => e.languages?.length === 1 && e.languages[0].key === '/languages/spa' && !/\s\/\s.*\s\/\s/.test(e.title || ''))
    .map((e) => cleanTitle(e.title).replace(/\s*[/=]\s*$/, '')).filter((t) => t && t.length < 90);
  if (!all.length || all.some((t) => norm(t) === norm(own))) return '';
  const times = new Map();
  for (const t of all) times.set(norm(t), [...(times.get(norm(t)) || []), t]);
  const t = [...times.values()].sort((a, b) => b.length - a.length)[0][0];
  return t[0].toUpperCase() + t.slice(1);
}

const text = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
// Libros en español con portada en una respuesta de Google Books: «Pecados 3. Rey de la codicia» vale para «Rey de la codicia».
export function fromFeed(xml, titles, author) {
  const want = titles.map(norm).filter(Boolean);
  return [...xml.matchAll(/<entry>.*?<\/entry>/gs)].map(([e]) => ({
    id: /\/volumes\/([\w-]+)<\/id>/.exec(e)?.[1], title: text(/<dc:title>(.*?)<\/dc:title>/s.exec(e)?.[1] || ''), spanish: /<dc:language>es</.test(e), image: e.includes('/2008/thumbnail'),
    authors: [...e.matchAll(/<dc:creator>(.*?)<\/dc:creator>/gs)].map((m) => text(m[1])),
  })).filter((b) => {
    const t = norm(cleanTitle(b.title)), tail = norm(b.title.split(/\d+\s*[.:]\s+/).pop().split(/\.\s+Edici/)[0].replace(/\s*\([^)]*\)\s*$/, ''));
    return b.id && b.spanish && b.image && !/\s\/\s.*\s\/\s|gu[ií]a de lectura|resumen|estuche|pack /i.test(b.title) && (want.includes(t) || want.includes(tail)) && b.authors.some((a) => sameAuthor(a, author));
  }).map((b) => b.id);
}
// Google Books tiene portadas de España que faltan en Open Library. Si no responde, el libro se queda como está.
async function google(l) {
  const r = await fetch(`https://books.google.com/books/feeds/volumes?${new URLSearchParams({ q: `${wordsOf(l.titles[0])} ${wordsOf(l.author.split(',')[0])}`, 'max-results': '10' })}`, { headers: UA, signal: AbortSignal.timeout(7000) }).catch(() => null);
  return r?.ok ? fromFeed(await r.text(), l.titles, l.author) : [];
}

// { ids, title }: portadas en español de un libro y, si está guardado con el título original, el español.
export async function spanishFor(b) {
  const l = lookup(b);
  if (!l) return { ids: [], title: '' };
  const r = await inOpenLibrary(b, l);
  return r.ids.length ? r : { ...r, ids: await google(r.title ? { ...l, titles: [r.title] } : l) };
}
async function inOpenLibrary(b, l) {
  const own = cleanTitle(b.title), title = own && l.translated && norm(own) === norm(l.en) ? l.titles[0] : '';
  const ready = [...(l.own ? [l.own] : []), ...known(l)];
  if (ready.length) return { ids: ready, title };
  const words = wordsOf(l.author.split(',')[0]).split(' ').pop();
  const q = `author:(${words}) AND (${l.search.map((t) => `title:"${wordsOf(t)}"`).join(' OR ')}) AND language:spa`;
  const docs = (await get(`${OL}/search.json?${new URLSearchParams({ q, limit: '20', fields: FIELDS })}`, UA)).docs || [];
  const names = l.search.map(norm), works = docs.filter((d) => /^\/works\/OL\d+W$/.test(d.key) && [d.title, d.editions?.docs?.[0]?.title].some((t) => names.includes(norm(cleanTitle(t))) && !/\s\/\s.*\s\/\s/.test(t))).slice(0, 2);
  const lists = await Promise.all(works.map(async (d) => (await get(`${OL}${d.key}/editions.json?limit=300`, UA)).entries || []));
  const ids = [...new Set([...spanishCovers(docs, l.titles, l.author), ...lists.flatMap((x) => coversIn(x, l))])];
  if (ids.length) return { ids, title };
  if (!l.translated) {
    // Fuera del catálogo: la misma obra puede tener ediciones en español con otro título.
    const at = works.findIndex((d) => norm(cleanTitle(d.title)) === norm(own) && (d.author_name || []).some((a) => sameAuthor(a, l.author))), other = at < 0 ? '' : titleIn(lists.flat(), own);
    return other ? { ids: coversIn(lists[at], { titles: [other], translated: false }), title: other } : { ids, title };
  }
  // Algunas fichas no dicen el idioma: vale el título español, si no es también el original.
  const loose = (await get(`${OL}/search.json?${new URLSearchParams({ q: `author:(${words}) AND title:"${wordsOf(l.titles[0])}"`, limit: '20', fields: 'title,author_name,cover_i,language' })}`, UA)).docs || [];
  return { ids: spanishCovers(loose.filter((d) => !d.language).map((d) => ({ ...d, language: ['spa'] })), l.titles.slice(0, 1), l.author), title };
}

// Al mejorar la búsqueda se sube este número y se vuelven a mirar todos.
const RULES = 4;
const ID = /^https:\/\/covers\.openlibrary\.org\/b\/id\/(\d+)-/;

// Pone en español el nombre de las sagas guardadas con el original.
async function reviewSagas(db, lib) {
  const { results } = await db.prepare(`SELECT s.lib, s.id, s.name, s.author FROM sagas s LEFT JOIN title_was t ON t.lib = s.lib AND t.id = 's:' || s.id WHERE t.id IS NULL ${lib ? 'AND s.lib = ?' : ''} LIMIT 200`).bind(...(lib ? [lib] : [])).all();
  const out = [], jobs = [];
  for (const s of results) {
    const k = named(s.name, s.author);
    if (!k?.alt || norm(k.name) === norm(k.alt) || norm(s.name) !== norm(k.alt)) continue;
    jobs.push(db.prepare("INSERT OR IGNORE INTO title_was VALUES (?1, 's:' || ?2, ?3)").bind(s.lib, s.id, s.name),
      db.prepare('UPDATE sagas SET name = ?1 WHERE lib = ?2 AND id = ?3 AND name = ?4 AND NOT EXISTS (SELECT 1 FROM sagas WHERE lib = ?2 AND name = ?1)').bind(k.name, s.lib, s.id, s.name));
    out.push(s.id);
  }
  if (jobs.length) await db.batch(jobs);
  return out;
}

// Revisa unos pocos libros guardados: portada de Open Library y título en otro idioma pasan al español.
// No toca nada más, ni las fotos subidas. Lo anterior queda en «was» y en title_was, y un título solo se cambia una vez.
export async function reviewBooks(db, { limit = 2, lib = null, find = spanishFor } = {}) {
  const sagas = await reviewSagas(db, lib);
  const { results } = await db.prepare(`SELECT b.lib, b.id, b.data, s.name AS saga, s.author AS writer, t.id AS retitled FROM books b
    LEFT JOIN sagas s ON s.lib = b.lib AND s.id = json_extract(b.data, '$.sagaId') LEFT JOIN cover_checks c ON c.lib = b.lib AND c.id = b.id
    LEFT JOIN title_was t ON t.lib = b.lib AND t.id = 'b:' || b.id
    WHERE c.cover IS NOT '${RULES} ' || COALESCE(json_extract(b.data, '$.cover'), '') ${lib ? 'AND b.lib = ?' : ''} ORDER BY random() LIMIT ?`).bind(...(lib ? [lib, limit] : [limit])).all();
  let done = 0, changed = sagas.length;
  const one = async (row) => {
    const b = JSON.parse(row.data), was = b.cover || '', { ids, title } = await find({ ...b, author: b.author || row.writer, saga: row.saga });
    const now = Number(ID.exec(was)?.[1]) || 0, next = now && ids.length && !ids.includes(now) ? coverUrl(ids[0]) : was;
    const jobs = [];
    if (title && b.title && !row.retitled) jobs.push(db.prepare("INSERT OR IGNORE INTO title_was VALUES (?1, 'b:' || ?2, ?3)").bind(row.lib, row.id, b.title),
      db.prepare("UPDATE books SET data = json_set(data, '$.title', ?1) WHERE lib = ?2 AND id = ?3 AND json_extract(data, '$.title') = ?4").bind(title, row.lib, row.id, b.title));
    if (next !== was) jobs.push(db.prepare("UPDATE books SET data = json_set(data, '$.cover', ?1) WHERE lib = ?2 AND id = ?3 AND json_extract(data, '$.cover') = ?4").bind(next, row.lib, row.id, was));
    if (jobs.length) changed += 1;
    jobs.push(db.prepare('INSERT INTO cover_checks VALUES (?, ?, ?, ?) ON CONFLICT (lib, id) DO UPDATE SET cover = excluded.cover, was = COALESCE(excluded.was, was)').bind(row.lib, row.id, `${RULES} ${next}`, next === was ? null : was));
    await db.batch(jobs);
    done += 1;
  };
  // Si Open Library no responde, el libro queda pendiente para la siguiente vez.
  await Promise.all(results.map((r) => one(r).catch((e) => console.warn(`portadas: ${e.message}`))));
  return { seen: results.length, done, changed };
}
