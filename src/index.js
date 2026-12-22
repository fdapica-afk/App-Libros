import { search } from './search.js';
import { remoteCover } from './covers.js';

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS libraries (id TEXT PRIMARY KEY, name TEXT NOT NULL, owner_hash TEXT NOT NULL, gift_hash TEXT NOT NULL, created INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sagas (lib TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, author TEXT NOT NULL, total INTEGER, created INTEGER NOT NULL, PRIMARY KEY (lib, id))`,
  `CREATE TABLE IF NOT EXISTS books (lib TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (lib, id))`,
  `CREATE TABLE IF NOT EXISTS covers (id TEXT PRIMARY KEY, lib TEXT NOT NULL, body BLOB NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS claims (lib TEXT NOT NULL, item TEXT NOT NULL, title TEXT NOT NULL, who TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY (lib, item))`,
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
const COVER = /^(https:\/\/(books\.google\.com|covers\.openlibrary\.org)\/|\/api\/covers\/[\w-]+$)/;

function cleanBook(d) {
  const sagaId = typeof d.sagaId === 'string' && ID.test(d.sagaId) ? d.sagaId : null;
  const vol = sagaId ? number(d.vol, 0, 999) : null;
  if (sagaId && vol === null) throw new Fail(400, 'Indica el número de tomo.');
  if (!['have', 'want', 'none'].includes(d.status)) throw new Fail(400, 'Estado no válido.');
  if (!['normal', 'especial', 'bolsillo'].includes(d.edition)) throw new Fail(400, 'Edición no válida.');
  const cover = text(d.cover, 500);
  return {
    title: text(d.title, 300), author: text(d.author, 300), publisher: text(d.publisher, 200),
    isbn: text(d.isbn, 20), description: text(d.description, 4000), notes: text(d.notes, 1000),
    status: d.status, edition: d.edition, sagaId, vol,
    cover: COVER.test(cover) ? cover : null, created: number(d.created, 0, 1e14) ?? Date.now(),
  };
}

// Un tomo de saga se reserva por saga y número, para poder regalar también los que no se han apuntado.
export const itemKey = (id, b) => (b.sagaId ? `s:${b.sagaId}:${b.vol}` : `b:${id}`);

async function role(env, req, lib) {
  const row = await env.DB.prepare('SELECT * FROM libraries WHERE id = ?').bind(lib).first();
  const key = bearer(req);
  const h = key && (await hash(key));
  if (row && h === row.owner_hash) return { row, role: 'owner' };
  if (row && h === row.gift_hash) return { row, role: 'gift' };
  throw new Fail(403, 'Este enlace no es válido.');
}

async function admin(req, env, id, action) {
  if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 8) throw new Fail(503, 'Falta configurar ADMIN_KEY (mínimo 8 caracteres).');
  if ((await hash(bearer(req))) !== (await hash(env.ADMIN_KEY))) throw new Fail(403, 'Contraseña incorrecta.');
  if (!id && req.method === 'GET') {
    const { results } = await env.DB.prepare('SELECT id, name, created FROM libraries ORDER BY created').all();
    return json({ libraries: results });
  }
  const owner = newKey(), gift = newKey();
  if (!id && req.method === 'POST') {
    const name = text((await body(req)).name, 80);
    if (!name) throw new Fail(400, 'Escribe un nombre.');
    const lib = newKey().slice(0, 12);
    await env.DB.prepare('INSERT INTO libraries VALUES (?, ?, ?, ?, ?)').bind(lib, name, await hash(owner), await hash(gift), Date.now()).run();
    return json({ id: lib, name, owner, gift }, 201);
  }
  if (id && action === 'keys' && req.method === 'POST') {
    const row = await env.DB.prepare('SELECT name FROM libraries WHERE id = ?').bind(id).first();
    if (!row) throw new Fail(404, 'No existe esa biblioteca.');
    await env.DB.prepare('UPDATE libraries SET owner_hash = ?, gift_hash = ? WHERE id = ?').bind(await hash(owner), await hash(gift), id).run();
    return json({ id, name: row.name, owner, gift });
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
    if (who === 'gift') out.claims = (await db.prepare('SELECT item, title, who, created FROM claims WHERE lib = ?').bind(lib).all()).results;
    return json(out);
  }

  if (kind === 'claims') {
    if (who !== 'gift') throw new Fail(404, 'No encontrado.');
    if (!/^(b:[\w-]{1,64}|s:[\w-]{1,64}:\d{1,3}(\.\d+)?)$/.test(id || '')) throw new Fail(400, 'Libro no válido.');
    if (m === 'PUT') {
      const d = await body(req), name = text(d.who, 60);
      if (!name) throw new Fail(400, 'Escribe tu nombre.');
      const r = await db.prepare('INSERT OR IGNORE INTO claims VALUES (?, ?, ?, ?, ?)').bind(lib, id, text(d.title, 300), name, Date.now()).run();
      if (!r.meta.changes) throw new Fail(409, 'Otra persona ya lo ha reservado.');
      return ok();
    }
    if (m === 'DELETE') {
      await db.prepare('DELETE FROM claims WHERE lib = ? AND item = ?').bind(lib, id).run();
      return ok();
    }
  }

  if (who !== 'owner') throw new Fail(403, 'Con este enlace no se puede cambiar la biblioteca.');

  if (kind === 'search' && m === 'GET') return json({ results: await search(new URL(req.url).searchParams.get('q') || '', env) });

  if (kind === 'covers' && m === 'POST') {
    const buf = await req.arrayBuffer(), h = new Uint8Array(buf.slice(0, 3));
    if (buf.byteLength > 600_000) throw new Fail(413, 'La foto pesa demasiado.');
    if (!(h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff)) throw new Fail(415, 'La portada debe ser una imagen JPG.');
    const cid = newKey();
    await db.prepare('INSERT INTO covers VALUES (?, ?, ?)').bind(cid, lib, buf).run();
    return json({ url: `/api/covers/${cid}` }, 201);
  }

  if (!ID.test(id || '')) throw new Fail(404, 'No encontrado.');
  if (kind === 'books' && (m === 'PUT' || m === 'DELETE')) {
    const prev = await db.prepare('SELECT data FROM books WHERE lib = ? AND id = ?').bind(lib, id).first();
    const old = prev && JSON.parse(prev.data);
    if (m === 'DELETE') {
      await db.prepare('DELETE FROM books WHERE lib = ? AND id = ?').bind(lib, id).run();
      return ok();
    }
    const book = cleanBook(await body(req));
    const jobs = [db.prepare('INSERT INTO books VALUES (?, ?, ?) ON CONFLICT (lib, id) DO UPDATE SET data = excluded.data').bind(lib, id, JSON.stringify(book))];
    // Si el libro cambia de saga o de tomo, su reserva lo acompaña.
    if (old && itemKey(id, old) !== itemKey(id, book))
      jobs.push(db.prepare('UPDATE OR IGNORE claims SET item = ? WHERE lib = ? AND item = ?').bind(itemKey(id, book), lib, itemKey(id, old)));
    if (old?.cover?.startsWith('/api/covers/') && old.cover !== book.cover)
      jobs.push(db.prepare('DELETE FROM covers WHERE lib = ? AND id = ?').bind(lib, old.cover.slice(12)));
    await db.batch(jobs);
    return ok();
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
    if (m === 'DELETE') {
      await db.prepare('DELETE FROM sagas WHERE lib = ? AND id = ?').bind(lib, id).run();
      return ok();
    }
  }
  throw new Fail(404, 'No encontrado.');
}

export default {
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
      if (area === 'admin' && a === 'libraries') return await admin(req, env, b, c);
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
