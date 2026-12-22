import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { unstable_dev } from 'wrangler';

let w;
const call = async (path, { key, method = 'GET', body } = {}) => {
  const r = await w.fetch('/api' + path, { method, headers: key ? { authorization: 'Bearer ' + key } : {}, body: body && (body instanceof Uint8Array ? body : JSON.stringify(body)) });
  const text = await r.text();
  return { status: r.status, text, json: () => JSON.parse(text) };
};
const book = (o) => ({ title: 'Circe', status: 'want', edition: 'normal', ...o });
before(async () => {
  w = await unstable_dev('src/index.js', { config: 'wrangler.jsonc', vars: { ADMIN_KEY: 'clave-de-prueba' }, persist: false, logLevel: 'error', experimental: { disableExperimentalWarning: true } });
});
after(() => w?.stop());
const create = async (name) => (await call('/admin/libraries', { key: 'clave-de-prueba', method: 'POST', body: { name } })).json();

test('solo la contraseña de administración crea bibliotecas', async () => {
  assert.equal((await call('/admin/libraries', { method: 'POST', body: { name: 'x' } })).status, 403);
  assert.equal((await call('/admin/libraries', { key: 'otra-clave', method: 'POST', body: { name: 'x' } })).status, 403);
});

test('la persona dueña nunca recibe las reservas', async () => {
  const { id, owner, gift } = await create('Ana');
  const L = '/lib/' + id;
  assert.equal((await call(L + '/sagas/s1', { key: owner, method: 'PUT', body: { name: 'Saga', total: 3 } })).status, 200);
  assert.equal((await call(L + '/books/b1', { key: owner, method: 'PUT', body: book() })).status, 200);
  assert.equal((await call(L + '/claims/b:b1', { key: gift, method: 'PUT', body: { who: 'Tía Secreta', title: 'Circe' } })).status, 200);
  assert.equal((await call(L + '/claims/s:s1:2', { key: gift, method: 'PUT', body: { who: 'Tía Secreta' } })).status, 200);
  assert.equal((await call(L + '/claims/b:b1', { key: gift, method: 'PUT', body: { who: 'Otra' } })).status, 409);

  const seen = [];
  for (const [p, method, body] of [['', 'GET'], ['/claims', 'GET'], ['/claims/b:b1', 'GET'], ['/claims/b:b1', 'PUT', { who: 'yo' }], ['/claims/b:b1', 'DELETE'], ['/claims/b:nada', 'DELETE'], ['/books/b1', 'PUT', book({ notes: 'n' })], ['/books/b1', 'GET']]) seen.push(await call(L + p, { key: owner, method, body }));
  for (const r of seen) assert.doesNotMatch(r.text, /claim|Secreta|reserva/i);
  assert.equal(seen[4].text, seen[5].text, 'la respuesta no delata si hay reserva');

  // Al meter el libro en una saga, la reserva lo sigue.
  await call(L + '/books/b1', { key: owner, method: 'PUT', body: book({ sagaId: 's1', vol: 1 }) });
  const g = (await call(L, { key: gift })).json();
  assert.deepEqual(g.claims.map((c) => c.item).sort(), ['s:s1:1', 's:s1:2']);
  assert.equal((await call(L + '/claims/s:s1:2', { key: gift, method: 'DELETE' })).status, 200);
  assert.equal((await call(L, { key: gift })).json().claims.length, 1);
});

test('el enlace de regalos no puede cambiar libros y las bibliotecas están separadas', async () => {
  const a = await create('A'), b = await create('B');
  assert.equal((await call(`/lib/${a.id}/books/x`, { key: a.gift, method: 'PUT', body: book() })).status, 403);
  assert.equal((await call(`/lib/${a.id}/books/x`, { key: a.gift, method: 'DELETE' })).status, 403);
  assert.equal((await call(`/lib/${a.id}`, { key: b.owner })).status, 403);
  assert.equal((await call(`/lib/${a.id}`)).status, 403);
  await call(`/lib/${a.id}/books/x`, { key: a.owner, method: 'PUT', body: book() });
  assert.equal((await call(`/lib/${b.id}`, { key: b.owner })).json().books.length, 0);
});

test('cambiar los enlaces anula los anteriores', async () => {
  const a = await create('C');
  const n = (await call(`/admin/libraries/${a.id}/keys`, { key: 'clave-de-prueba', method: 'POST', body: {} })).json();
  assert.equal((await call('/lib/' + a.id, { key: a.owner })).status, 403);
  assert.equal((await call('/lib/' + a.id, { key: n.gift })).json().role, 'gift');
});

test('valida los datos y guarda portadas JPG', async () => {
  const a = await create('D'), P = (o) => call(`/lib/${a.id}/books/x`, { key: a.owner, method: 'PUT', body: book(o) });
  assert.equal((await P({ status: 'x' })).status, 400);
  assert.equal((await P({ sagaId: 's' })).status, 400);
  await P({ cover: 'https://malo.example/x.jpg' });
  assert.equal((await call('/lib/' + a.id, { key: a.owner })).json().books[0].cover, null);
  assert.equal((await call(`/lib/${a.id}/covers`, { key: a.owner, method: 'POST', body: new Uint8Array([1, 2, 3]) })).status, 415);
  const { url } = (await call(`/lib/${a.id}/covers`, { key: a.owner, method: 'POST', body: new Uint8Array([0xff, 0xd8, 0xff, 0]) })).json();
  assert.equal((await call(url.slice(4))).status, 200);
  await P({ cover: url }); await P({ cover: '' });
  assert.equal((await call(url.slice(4))).status, 404, 'la portada sustituida se borra');
});
