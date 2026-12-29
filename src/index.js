import { search } from './search.js';
import { series, searchSagas } from './series.js';
import { remoteCover } from './covers.js';
import { sameBook } from '../public/libros.js';
import { reviewBooks } from './portadas.js';
import { synopsis } from './sinopsis.js';

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS libraries (id TEXT PRIMARY KEY, name TEXT NOT NULL, owner_hash TEXT NOT NULL, gift_hash TEXT NOT NULL, created INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sagas (lib TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, author TEXT NOT NULL, total INTEGER, created INTEGER NOT NULL, PRIMARY KEY (lib, id))`,
  `CREATE TABLE IF NOT EXISTS books (lib TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (lib, id))`,
  `CREATE TABLE IF NOT EXISTS covers (id TEXT PRIMARY KEY, lib TEXT NOT NULL, body BLOB NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS claims (lib TEXT NOT NULL, item TEXT NOT NULL, title TEXT NOT NULL, who TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY (lib, item))`,
  // Estado y nota de cada reserva. Va aparte para no tocar las reservas que ya existían.
  `CREATE TABLE IF NOT EXISTS claim_info (lib TEXT NOT NULL, item TEXT NOT NULL, state TEXT NOT NULL, note TEXT NOT NULL, PRIMARY KEY (lib, item))`,
  // Libros reservados que se han borrado: si se vuelven a apuntar, recuperan su reserva.
  `CREATE TABLE IF NOT EXISTS gone (lib TEXT NOT NULL, item TEXT NOT NULL, title TEXT NOT NULL, author TEXT NOT NULL, PRIMARY KEY (lib, item))`,
  `CREATE TABLE IF NOT EXISTS dates (lib TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, day TEXT NOT NULL, yearly INTEGER NOT NULL, PRIMARY KEY (lib, id))`,
  // Retos de lectura. Solo los recibe la persona dueña.
  `CREATE TABLE IF NOT EXISTS goals (lib TEXT NOT NULL, year INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (lib, year))`,
  // Portadas ya revisadas y, si se cambió, la que había.
  `CREATE TABLE IF NOT EXISTS cover_checks (lib TEXT NOT NULL, id TEXT NOT NULL, cover TEXT NOT NULL, was TEXT, PRIMARY KEY (lib, id))`,
  // Sinopsis encontradas, comunes a todas las bibliotecas. No dice de quién es cada libro.
  `CREATE TABLE IF NOT EXISTS synopses (id TEXT PRIMARY KEY, lang TEXT NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL)`,
  // Títulos y nombres de saga que se han pasado al español, con el que tenían.
  `CREATE TABLE IF NOT EXISTS title_was (lib TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, PRIMARY KEY (lib, id))`,
  `CREATE TABLE IF NOT EXISTS links (lib TEXT NOT NULL, role TEXT NOT NULL, sealed TEXT NOT NULL, PRIMARY KEY (lib, role))`,
];
let ready;
const init = (db) => (ready ??= db.batch(SCHEMA.map((s) => db.prepare(s))).catch((e) => { ready = undefined; throw e; }));

class Fail extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
const ok = () => json({ ok: true });

const newKey = () => [...crypto.getRandomValues(new Uint8Array(20))].map((b) => b.toString(16).padStart(2, '0')).join('');
async function hash(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const bearer = (req) => (req.headers.get('authorization') || '').replace(/^Bearer /, '');

async function body(req) {
  if (Number(req.headers.get('content-length')) > 50_000) throw new Fail(413, 'Demasiado largo.');
  const data = await req.json().catch(() => null);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Fail(400, 'Datos no válidos.');
  return data;
}
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const ID = /^[\w-]{1,64}$/;
const number = (v, min, max) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null);
const realDay = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v) ? v : null);
const COVER = /^(https:\/\/(books\.google\.com|covers\.openlibrary\.org)\/|\/api\/covers\/[\w-]+$)/;

// Lectura y préstamos son privados: el enlace de regalos no los recibe.
const PRIVATE = ['read', 'readOn', 'rating', 'review', 'loan'];
function cleanLoan(v) {
  const who = text(v?.who, 60);
  return who ? { who, since: /^\d{4}-\d{2}-\d{2}$/.test(v.since) ? v.since : null } : null;
}

// `old` completa lo que no mande una versión anterior de la app que siga abierta.
function cleanBook(given, old) {
  const d = { ...given };
  for (const k of ['prio', 'release', ...PRIVATE]) if (d[k] === undefined) d[k] = old?.[k];
  const sagaId = typeof d.sagaId === 'string' && ID.test(d.sagaId) ? d.sagaId : null;
  const vol = sagaId ? number(d.vol, 0, 999) : null;
  if (sagaId && vol === null) throw new Fail(400, 'Indica el número de tomo.');
  if (!['have', 'want', 'none'].includes(d.status)) throw new Fail(400, 'Estado no válido.');
  if (!['normal', 'especial', 'bolsillo'].includes(d.edition)) throw new Fail(400, 'Edición no válida.');
  const cover = text(d.cover, 500);
  const readOn = /^(19|20)\d\d$/.test(d.readOn) ? d.readOn : realDay(d.readOn);
  return {
    title: text(d.title, 300), author: text(d.author, 300), publisher: text(d.publisher, 200),
    isbn: text(d.isbn, 20), description: text(d.description, 4000), notes: text(d.notes, 1000),
    status: d.status, edition: d.edition, sagaId, vol,
    prio: [1, 2, 3].includes(d.prio) ? d.prio : 2, read: ['reading', 'read'].includes(d.read) ? d.read : '', readOn: d.read === 'read' ? readOn : null,
    rating: Number.isInteger(d.rating) ? number(d.rating, 1, 5) : null, review: text(d.review, 2000), loan: cleanLoan(d.loan),
    release: realDay(d.release), cover: COVER.test(cover) ? cover : null, created: number(d.created, 0, 1e14) ?? Date.now(),
  };
}

// Un tomo de saga se reserva por saga y número, para poder regalar también los que no se han apuntado.
export const itemKey = (id, b) => (b.sagaId ? `s:${b.sagaId}:${b.vol}` : `b:${id}`);

// Reserva de un libro borrado que se vuelve a apuntar con otra ficha. Las ya entregadas no cuentan.
async function lostClaim(db, lib, id, book) {
  const [c, b] = await db.batch([
    db.prepare("SELECT c.item, coalesce(g.title, c.title) AS title, g.author FROM claims c LEFT JOIN gone g ON g.lib = c.lib AND g.item = c.item LEFT JOIN claim_info i ON i.lib = c.lib AND i.item = c.item WHERE c.lib = ? AND coalesce(i.state, '') <> 'given' AND (g.item IS NOT NULL OR c.item LIKE 'b:%') ORDER BY c.created").bind(lib),
    db.prepare("SELECT id, json_extract(data, '$.sagaId') AS sagaId, json_extract(data, '$.vol') AS vol FROM books WHERE lib = ?").bind(lib),
  ]);
  const used = new Set(b.results.map((x) => itemKey(x.id, x)));
  return c.results.find((x) => !used.has(x.item) && x.item !== itemKey(id, book) && sameBook(x, { title: book.title, author: book.author }))?.item;
}
// Pasa una reserva a otro libro, si ese no tiene ya una y el libro se ha guardado tal cual.
const moveClaim = (db, lib, id, from, to, data) => ['claim_info', 'claims'].map((t) => db.prepare(`UPDATE OR ${t === 'claims' ? 'IGNORE' : 'REPLACE'} ${t} SET item = ?1 WHERE lib = ?2 AND item = ?3 AND NOT EXISTS (SELECT 1 FROM claims WHERE lib = ?2 AND item = ?1) AND EXISTS (SELECT 1 FROM books WHERE lib = ?2 AND id = ?4 AND data = ?5)`).bind(to, lib, from, id, data));

async function role(env, req, lib) {
  const row = await env.DB.prepare('SELECT * FROM libraries WHERE id = ?').bind(lib).first();
  const key = bearer(req);
  const h = key && (await hash(key));
  if (row && h === row.owner_hash) return { row, role: 'owner' };
  if (row && h === row.gift_hash) return { row, role: 'gift' };
  // Quien administra ve lo mismo que quienes regalan; los libros solo los cambia su dueña o dueño.
  if (row && key && (await isAdmin(env, key))) return { row, role: 'gift' };
  throw new Fail(403, 'Este enlace no es válido.');
}

// El móvil de quien administra guarda este pase, no la contraseña. Al cambiar ADMIN_KEY deja de valer.
const adminPass = (env) => hash(`pase:${env.ADMIN_KEY}`);
async function isAdmin(env, key) {
  if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 8) return false;
  return (await hash(key)) === (await hash(await adminPass(env)));
}

// Los enlaces se guardan cifrados con ADMIN_KEY para poder volver a mostrarlos.
async function sealer(env) {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`enlaces:${env.ADMIN_KEY}`));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
const b64 = (u) => btoa(String.fromCharCode(...u));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function saveLink(env, lib, who, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const box = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await sealer(env), new TextEncoder().encode(key));
  return env.DB.prepare('INSERT OR REPLACE INTO links VALUES (?, ?, ?)').bind(lib, who, `${b64(iv)}.${b64(new Uint8Array(box))}`);
}
async function openLink(secret, sealed) {
  try {
    const [iv, box] = sealed.split('.').map(unb64);
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, secret, box));
  } catch { return null; }
}

async function admin(req, env, area, id, action) {
  const m = req.method, db = env.DB, key = bearer(req);
  if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 8) throw new Fail(503, 'Falta configurar ADMIN_KEY (mínimo 8 caracteres).');
  if (area === 'login' && m === 'POST') {
    const { password } = await body(req);
    if (typeof password !== 'string' || (await hash(password)) !== (await hash(env.ADMIN_KEY))) throw new Fail(403, 'Contraseña incorrecta.');
    return json({ pass: await adminPass(env) });
  }
  if (!(await isAdmin(env, key))) throw new Fail(403, 'Vuelve a entrar con la contraseña de administración.');
  if (area !== 'libraries') throw new Fail(404, 'No encontrado.');

  if (!id && m === 'GET') {
    const [l, k, n] = await db.batch([
      db.prepare('SELECT id, name, created FROM libraries ORDER BY created'),
      db.prepare('SELECT lib, role, sealed FROM links'),
      db.prepare("SELECT lib, json_extract(data, '$.status') AS status, count(*) AS n FROM books GROUP BY 1, 2"),
    ]);
    const secret = await sealer(env), links = {};
    for (const x of k.results) (links[x.lib] ??= {})[x.role] = await openLink(secret, x.sealed);
    const count = (lib, status) => n.results.find((x) => x.lib === lib && x.status === status)?.n || 0;
    return json({ libraries: l.results.map((x) => ({ ...x, have: count(x.id, 'have'), want: count(x.id, 'want'), links: { owner: null, gift: null, ...links[x.id] } })) });
  }
  if (!id && m === 'POST') {
    const name = text((await body(req)).name, 80);
    if (!name) throw new Fail(400, 'Escribe un nombre.');
    const lib = newKey().slice(0, 12), owner = newKey(), gift = newKey();
    await db.batch([
      db.prepare('INSERT INTO libraries VALUES (?, ?, ?, ?, ?)').bind(lib, name, await hash(owner), await hash(gift), Date.now()),
      await saveLink(env, lib, 'owner', owner), await saveLink(env, lib, 'gift', gift),
    ]);
    return json({ id: lib, name, owner, gift }, 201);
  }

  const row = id && (await db.prepare('SELECT * FROM libraries WHERE id = ?').bind(id).first());
  if (!row) throw new Fail(404, 'No existe esa biblioteca.');
  if (!action && m === 'PATCH') {
    const name = text((await body(req)).name, 80);
    if (!name) throw new Fail(400, 'Escribe un nombre.');
    await db.prepare('UPDATE libraries SET name = ? WHERE id = ?').bind(name, id).run();
    return ok();
  }
  if (!action && m === 'DELETE') {
    if (text((await body(req)).name, 80) !== row.name) throw new Fail(400, 'El nombre no coincide.');
    await db.batch(['books', 'sagas', 'covers', 'claims', 'claim_info', 'gone', 'dates', 'goals', 'cover_checks', 'title_was', 'links'].map((t) => db.prepare(`DELETE FROM ${t} WHERE lib = ?`).bind(id))
      .concat(db.prepare('DELETE FROM libraries WHERE id = ?').bind(id)));
    return ok();
  }
  // Cambia un solo enlace: el anterior deja de funcionar y el otro sigue igual.
  if (action === 'keys' && m === 'POST') {
    const who = (await body(req)).role;
    if (who !== 'owner' && who !== 'gift') throw new Fail(400, 'Enlace no válido.');
    const fresh = newKey();
    await db.batch([db.prepare(`UPDATE libraries SET ${who}_hash = ? WHERE id = ?`).bind(await hash(fresh), id), await saveLink(env, id, who, fresh)]);
    return json({ key: fresh });
  }
  // Recupera un enlace creado antes de que se guardaran, si es uno de los que valen ahora.
  if (action === 'links' && m === 'POST') {
    const given = text((await body(req)).key, 100), h = await hash(given);
    const who = h === row.owner_hash ? 'owner' : h === row.gift_hash ? 'gift' : null;
    if (!who) throw new Fail(400, 'Ese enlace no es de esta biblioteca o ya no vale.');
    await (await saveLink(env, id, who, given)).run();
    return json({ role: who });
  }
  throw new Fail(404, 'No encontrado.');
}

async function library(req, env, lib, kind, id) {
  const { row, role: who } = await role(env, req, lib);
  const db = env.DB, m = req.method;

  if (!kind && m === 'GET') {
    const [b, s] = await db.batch([
      db.prepare('SELECT id, data FROM books WHERE lib = ?').bind(lib),
      db.prepare('SELECT id, name, author, total, created FROM sagas WHERE lib = ?').bind(lib),
    ]);
    const out = { name: row.name, role: who, books: b.results.map((x) => ({ ...JSON.parse(x.data), id: x.id })), sagas: s.results };
    // Las reservas solo se leen y se envían con el enlace de regalos.
    if (who === 'gift') for (const b of out.books) for (const k of PRIVATE) delete b[k];
    if (who === 'owner') out.goals = Object.fromEntries((await db.prepare('SELECT year, n FROM goals WHERE lib = ?').bind(lib).all()).results.map((x) => [x.year, x.n]));
    if (who === 'gift') {
      const [c, f] = await db.batch([
        db.prepare("SELECT c.item, c.title, c.who, c.created, coalesce(i.state, '') AS state, coalesce(i.note, '') AS note FROM claims c LEFT JOIN claim_info i ON i.lib = c.lib AND i.item = c.item WHERE c.lib = ?").bind(lib),
        db.prepare('SELECT id, name, day, yearly FROM dates WHERE lib = ?').bind(lib),
      ]);
      out.claims = c.results;
      out.dates = f.results.map((x) => ({ ...x, yearly: !!x.yearly }));
    }
    return json(out);
  }

  if (kind === 'claims') {
    if (who !== 'gift') throw new Fail(404, 'No encontrado.');
    if (!/^(b:[\w-]{1,64}|s:[\w-]{1,64}:\d{1,3}(\.\d+)?)$/.test(id || '')) throw new Fail(400, 'Libro no válido.');
    if (m === 'PUT' || m === 'PATCH') {
      const d = await body(req), name = text(d.who, 60);
      if (!name) throw new Fail(400, 'Escribe tu nombre.');
      const info = db.prepare('INSERT OR REPLACE INTO claim_info VALUES (?, ?, ?, ?)').bind(lib, id, ['bought', 'share', 'given'].includes(d.state) ? d.state : '', text(d.note, 300));
      if (m === 'PATCH') {
        const r = await db.prepare('UPDATE claims SET who = ? WHERE lib = ? AND item = ?').bind(name, lib, id).run();
        if (!r.meta.changes) throw new Fail(404, 'Esa reserva ya no existe.');
        await info.run();
        return ok();
      }
      const r = await db.prepare('INSERT OR IGNORE INTO claims VALUES (?, ?, ?, ?, ?)').bind(lib, id, text(d.title, 300), name, Date.now()).run();
      if (!r.meta.changes) throw new Fail(409, 'Otra persona ya lo ha reservado.');
      await info.run();
      return ok();
    }
    if (m === 'DELETE') {
      await db.batch(['claims', 'claim_info', 'gone'].map((t) => db.prepare(`DELETE FROM ${t} WHERE lib = ? AND item = ?`).bind(lib, id)));
      return ok();
    }
  }

  // La sinopsis la puede leer cualquiera que vea la biblioteca. La que se haya escrito en el libro va primero.
  if (kind === 'synopsis' && m === 'GET' && ID.test(id || '')) {
    const row = await db.prepare(`SELECT b.data, s.name AS saga, s.author AS writer FROM books b LEFT JOIN sagas s ON s.lib = b.lib AND s.id = json_extract(b.data, '$.sagaId') WHERE b.lib = ? AND b.id = ?`).bind(lib, id).first();
    if (!row) throw new Fail(404, 'Ese libro ya no está en la biblioteca.');
    const b = JSON.parse(row.data);
    return json(b.description ? { text: b.description, lang: 'es' } : await synopsis(db, { ...b, author: b.author || row.writer, saga: row.saga }));
  }

  // La app abierta pide revisar sus libros de dos en dos. Solo pone en español portadas y títulos; no acepta datos.
  if (kind === 'review' && m === 'POST') return json(await reviewBooks(db, { lib }));

  // Fechas especiales de quienes regalan: la persona dueña tampoco las recibe.
  if (kind === 'dates') {
    if (who !== 'gift' || !ID.test(id || '')) throw new Fail(404, 'No encontrado.');
    if (m === 'PUT') {
      const d = await body(req), name = text(d.name, 60), day = realDay(d.day);
      if (!name) throw new Fail(400, 'Escribe qué se celebra.');
      if (!day) throw new Fail(400, 'Elige la fecha.');
      const { n } = await db.prepare('SELECT count(*) AS n FROM dates WHERE lib = ? AND id <> ?').bind(lib, id).first();
      if (n >= 30) throw new Fail(400, 'Ya hay 30 fechas. Elimina alguna antes.');
      await db.prepare('INSERT OR REPLACE INTO dates VALUES (?, ?, ?, ?, ?)').bind(lib, id, name, day, d.yearly ? 1 : 0).run();
      return ok();
    }
    if (m === 'DELETE') {
      await db.prepare('DELETE FROM dates WHERE lib = ? AND id = ?').bind(lib, id).run();
      return ok();
    }
  }

  if (who !== 'owner') throw new Fail(403, 'Con este enlace no se puede cambiar la biblioteca.');

  if (kind === 'search' && m === 'GET') {
    const q = new URL(req.url).searchParams.get('q') || '';
    const [books, sagas] = await Promise.allSettled([search(q, env), searchSagas(q)]);
    if (books.status === 'rejected' && !sagas.value?.length) throw books.reason;
    return json({ results: books.value || [], sagas: sagas.value || [] });
  }

  if (kind === 'series' && m === 'GET') return json(await series(new URL(req.url).searchParams));

  if (kind === 'covers' && m === 'POST') {
    const buf = await req.arrayBuffer(), h = new Uint8Array(buf.slice(0, 3));
    if (buf.byteLength > 600_000) throw new Fail(413, 'La foto pesa demasiado.');
    if (!(h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff)) throw new Fail(415, 'La portada debe ser una imagen JPG.');
    const cid = newKey();
    await db.prepare('INSERT INTO covers VALUES (?, ?, ?)').bind(cid, lib, buf).run();
    return json({ url: `/api/covers/${cid}` }, 201);
  }

  if (kind === 'goals' && m === 'PUT' && /^20\d\d$/.test(id || '')) {
    const { n } = await body(req);
    if (n !== null && !(Number.isInteger(n) && n >= 1 && n <= 999)) throw new Fail(400, 'La meta debe ser un número entre 1 y 999.');
    await (n === null ? db.prepare('DELETE FROM goals WHERE lib = ? AND year = ?').bind(lib, Number(id)) : db.prepare('INSERT OR REPLACE INTO goals VALUES (?, ?, ?)').bind(lib, Number(id), n)).run();
    return ok();
  }

  if (!ID.test(id || '')) throw new Fail(404, 'No encontrado.');
  if (kind === 'books' && m === 'DELETE') {
    const prev = await db.prepare('SELECT data FROM books WHERE lib = ? AND id = ?').bind(lib, id).first(), old = prev && JSON.parse(prev.data);
    await db.batch([
      ...(old ? [db.prepare('INSERT OR REPLACE INTO gone SELECT lib, item, ?, ? FROM claims WHERE lib = ? AND item = ?').bind(old.title, old.author, lib, itemKey(id, old))] : []),
      db.prepare('DELETE FROM books WHERE lib = ? AND id = ?').bind(lib, id),
    ]);
    return ok();
  }
  // PUT guarda el libro entero; PATCH, solo lo que ha cambiado, para no pisar lo que se haga desde otro móvil.
  if (kind === 'books' && (m === 'PUT' || m === 'PATCH')) {
    const given = await body(req);
    for (let i = 0; i < 5; i++) {
      const prev = await db.prepare('SELECT data FROM books WHERE lib = ? AND id = ?').bind(lib, id).first(), old = prev && JSON.parse(prev.data);
      if (m === 'PATCH' && !old) throw new Fail(404, 'Ese libro ya no está en la biblioteca.');
      const book = cleanBook(m === 'PATCH' ? { ...old, ...given } : given, old), data = JSON.stringify(book), key = itemKey(id, book);
      const jobs = [old ? db.prepare('UPDATE books SET data = ? WHERE lib = ? AND id = ? AND data = ?').bind(data, lib, id, prev.data) : db.prepare('INSERT OR IGNORE INTO books VALUES (?, ?, ?)').bind(lib, id, data)];
      // Si el libro cambia de saga o de tomo, su reserva lo acompaña. Si es nuevo, recupera la que tenía antes de borrarse.
      const from = old ? itemKey(id, old) : await lostClaim(db, lib, id, book);
      if (from && from !== key) jobs.push(...moveClaim(db, lib, id, from, key, data));
      jobs.push(db.prepare('DELETE FROM gone WHERE lib = ?1 AND (item = ?2 OR item NOT IN (SELECT item FROM claims WHERE lib = ?1))').bind(lib, key));
      if (old?.cover?.startsWith('/api/covers/') && old.cover !== book.cover)
        jobs.push(db.prepare('DELETE FROM covers WHERE lib = ?1 AND id = ?2 AND EXISTS (SELECT 1 FROM books WHERE lib = ?1 AND id = ?3 AND data = ?4)').bind(lib, old.cover.slice(12), id, data));
      // Si alguien lo ha cambiado entre la lectura y la escritura, se repite con lo último.
      if ((await db.batch(jobs))[0].meta.changes) return json({ ok: true, book });
    }
    throw new Fail(409, 'Otra persona lo está cambiando. Inténtalo de nuevo.');
  }
  if (kind === 'sagas') {
    if (m === 'PUT') {
      const d = await body(req), name = text(d.name, 200), total = d.total == null ? null : number(d.total, 1, 300);
      if (!name) throw new Fail(400, 'Escribe el nombre de la saga.');
      if (d.total != null && !Number.isInteger(total)) throw new Fail(400, 'Total de tomos no válido.');
      await db.prepare('INSERT INTO sagas VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (lib, id) DO UPDATE SET name = excluded.name, author = excluded.author, total = excluded.total')
        .bind(lib, id, name, text(d.author, 300), total, number(d.created, 0, 1e14) ?? Date.now()).run();
      return ok();
    }
    // Solo lo que ha cambiado, igual que en los libros.
    if (m === 'PATCH') {
      const old = await db.prepare('SELECT name, author, total FROM sagas WHERE lib = ? AND id = ?').bind(lib, id).first(), d = await body(req), set = {};
      if (!old) throw new Fail(404, 'Esa saga ya no está en la biblioteca.');
      if ('name' in d && !(set.name = text(d.name, 200))) throw new Fail(400, 'Escribe el nombre de la saga.');
      if ('author' in d) set.author = text(d.author, 300);
      if ('total' in d) set.total = d.total == null ? null : number(d.total, 1, 300);
      if (d.total != null && !Number.isInteger(set.total)) throw new Fail(400, 'Total de tomos no válido.');
      const keys = Object.keys(set);
      if (keys.length) await db.prepare(`UPDATE sagas SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE lib = ? AND id = ?`).bind(...keys.map((k) => set[k]), lib, id).run();
      return ok();
    }
    if (m === 'DELETE') {
      await db.prepare('DELETE FROM sagas WHERE lib = ? AND id = ?').bind(lib, id).run();
      return ok();
    }
  }
  throw new Fail(404, 'No encontrado.');
}

export default {
  // Cada pocos minutos pone en español portadas y títulos que se guardaron en otro idioma.
  async scheduled(event, env) {
    await init(env.DB);
    const r = await reviewBooks(env.DB);
    if (r.seen) console.log(`revisión: ${r.done} de ${r.seen}, ${r.changed} cambios`);
  },
  async fetch(req, env) {
    try {
      const [, api, area, a, b, c] = new URL(req.url).pathname.split('/').map(decodeURIComponent);
      if (api !== 'api') return env.ASSETS.fetch(req);
      if (area === 'img' && req.method === 'GET') {
        const img = await remoteCover(new URL(req.url).searchParams.get('u') || '').catch((e) => { console.warn(`portada: ${e.message}`); return null; });
        if (img) return img;
        throw new Fail(404, 'No hay portada.');
      }
      await init(env.DB);
      if (area === 'admin') return await admin(req, env, a, b, c);
      if (area === 'lib' && a) return await library(req, env, a, b, c);
      if (area === 'covers' && a && req.method === 'GET') {
        const row = await env.DB.prepare('SELECT body FROM covers WHERE id = ?').bind(a).first();
        if (row) return new Response(new Uint8Array(row.body), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
      }
      throw new Fail(404, 'No encontrado.');
    } catch (e) {
      if (e instanceof Fail) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Algo ha fallado. Inténtalo de nuevo.' }, 500);
    }
  },
};
