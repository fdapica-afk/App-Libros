import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { unstable_dev } from 'wrangler';

let w, pass;
const call = async (path, { key, method = 'GET', body } = {}) => {
  const r = await w.fetch('/api' + path, { method, headers: key ? { authorization: 'Bearer ' + key } : {}, body: body && (body instanceof Uint8Array ? body : JSON.stringify(body)) });
  const text = await r.text();
  return { status: r.status, text, json: () => JSON.parse(text) };
};
const book = (o) => ({ title: 'Circe', status: 'want', edition: 'normal', ...o });
before(async () => {
  w = await unstable_dev('src/index.js', { config: 'wrangler.jsonc', vars: { ADMIN_KEY: 'clave ñ@#€ de prueba' }, persist: false, logLevel: 'error', experimental: { disableExperimentalWarning: true } });
  pass = (await call('/admin/login', { method: 'POST', body: { password: 'clave ñ@#€ de prueba' } })).json().pass;
});
after(() => w?.stop());
const create = async (name) => (await call('/admin/libraries', { key: pass, method: 'POST', body: { name } })).json();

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

test('la contraseña mala no entra y el pase no es la contraseña', async () => {
  assert.equal((await call('/admin/login', { method: 'POST', body: { password: 'otra' } })).status, 403);
  assert.match(pass, /^[0-9a-f]{64}$/);
});

test('ni la dueña ni quien regala pueden administrar', async () => {
  const a = await create('Privada');
  for (const key of [a.owner, a.gift, undefined]) {
    assert.equal((await call('/admin/libraries', { key })).status, 403);
    assert.equal((await call('/admin/libraries/' + a.id, { key, method: 'DELETE', body: { name: 'Privada' } })).status, 403);
    assert.equal((await call(`/admin/libraries/${a.id}/keys`, { key, method: 'POST', body: { role: 'gift' } })).status, 403);
  }
  assert.equal((await call('/lib/' + a.id, { key: a.owner })).json().links, undefined);
});

test('quien administra ve la biblioteca, sus enlaces y los renueva por separado', async () => {
  const a = await create('C'), one = async () => (await call('/admin/libraries', { key: pass })).json().libraries.find((l) => l.id === a.id);
  assert.deepEqual((await one()).links, { owner: a.owner, gift: a.gift });
  assert.equal((await call('/lib/' + a.id, { key: pass })).json().role, 'gift');
  assert.equal((await call(`/lib/${a.id}/books/x`, { key: pass, method: 'PUT', body: book() })).status, 403);
  await call(`/lib/${a.id}/books/x`, { key: a.owner, method: 'PUT', body: book() });
  assert.equal((await one()).want, 1);

  const { key } = (await call(`/admin/libraries/${a.id}/keys`, { key: pass, method: 'POST', body: { role: 'gift' } })).json();
  assert.equal((await call('/lib/' + a.id, { key: a.gift })).status, 403);
  assert.equal((await call('/lib/' + a.id, { key })).json().role, 'gift');
  assert.equal((await call('/lib/' + a.id, { key: a.owner })).json().role, 'owner');

  assert.equal((await call(`/admin/libraries/${a.id}/links`, { key: pass, method: 'POST', body: { key: a.gift } })).status, 400);
  assert.equal((await call(`/admin/libraries/${a.id}/links`, { key: pass, method: 'POST', body: { key: a.owner } })).json().role, 'owner');
  await call('/admin/libraries/' + a.id, { key: pass, method: 'PATCH', body: { name: 'Nueva' } });
  assert.equal((await one()).name, 'Nueva');
});

test('eliminar pide el nombre y solo borra esa biblioteca', async () => {
  const a = await create('Borrar'), b = await create('Quedar');
  await call(`/lib/${b.id}/books/x`, { key: b.owner, method: 'PUT', body: book() });
  assert.equal((await call('/admin/libraries/' + a.id, { key: pass, method: 'DELETE', body: { name: 'otro' } })).status, 400);
  assert.equal((await call('/admin/libraries/' + a.id, { key: pass, method: 'DELETE', body: { name: 'Borrar' } })).status, 200);
  assert.equal((await call('/lib/' + a.id, { key: a.owner })).status, 403);
  assert.equal((await call('/lib/' + b.id, { key: b.owner })).json().books.length, 1);
});

test('lectura y préstamos no llegan al enlace de regalos, y la ilusión sí', async () => {
  const a = await create('L'), P = (o) => call(`/lib/${a.id}/books/x`, { key: a.owner, method: 'PUT', body: book(o) });
  const get = async (key) => (await call('/lib/' + a.id, { key })).json().books[0];
  await P({ status: 'have', prio: 3, read: 'read', rating: 4, review: 'Secreto', loan: { who: 'Luis', since: '2026-12-01' } });
  const own = await get(a.owner);
  assert.deepEqual([own.read, own.rating, own.review, own.loan], ['read', 4, 'Secreto', { who: 'Luis', since: '2026-12-01' }]);
  for (const key of [a.gift, pass]) {
    const b = await get(key);
    assert.equal(b.prio, 3);
    for (const k of ['read', 'rating', 'review', 'loan']) assert.ok(!(k in b), k);
  }
  // Una versión anterior de la app no manda estos campos: se conservan.
  await P({ status: 'have' });
  assert.equal((await get(a.owner)).loan.who, 'Luis');
  await P({ status: 'have', loan: null, rating: 9, prio: 7 });
  const b = await get(a.owner);
  assert.deepEqual([b.loan, b.rating, b.prio], [null, null, 2]);
});

test('pasar a «Tengo» responde igual con o sin reserva', async () => {
  const a = await create('T'), P = (id, status) => call(`/lib/${a.id}/books/${id}`, { key: a.owner, method: 'PUT', body: book({ status, created: 1 }) });
  await P('con', 'want'); await P('sin', 'want');
  await call(`/lib/${a.id}/claims/b:con`, { key: a.gift, method: 'PUT', body: { who: 'Tía' } });
  const x = await P('con', 'have'), y = await P('sin', 'have');
  assert.deepEqual([x.status, x.text], [y.status, y.text]);
  assert.equal((await call('/lib/' + a.id, { key: a.gift })).json().claims.length, 1);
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

test('nombre, estado, nota y fechas de los regalos nunca llegan a la persona dueña', async () => {
  const a = await create('G'), L = '/lib/' + a.id, G = (p, method, body) => call(L + p, { key: a.gift, method, body });
  await call(L + '/sagas/s1', { key: a.owner, method: 'PUT', body: { name: 'Saga', total: 3 } });
  await call(L + '/books/b1', { key: a.owner, method: 'PUT', body: book() });
  const before = await call(L, { key: a.owner });
  await G('/claims/b:b1', 'PUT', { who: 'Tía Secreta', state: 'share', note: 'Nota oculta', title: 'Circe' });
  assert.equal((await G('/claims/b:b1', 'PATCH', { who: 'Tía Secreta y Luis', state: 'bought', note: 'Nota oculta 2' })).status, 200);
  assert.equal((await G('/claims/b:nada', 'PATCH', { who: 'X' })).status, 404);
  assert.equal((await G('/dates/f1', 'PUT', { name: 'Fiesta sorpresa', day: '1990-05-12', yearly: true })).status, 200);
  assert.equal((await G('/dates/f2', 'PUT', { name: 'Mal', day: '2026-02-31' })).status, 400);
  assert.equal((await G('/dates/f2', 'PUT', { name: '', day: '2026-02-01' })).status, 400);

  assert.equal((await call(L, { key: a.owner })).text, before.text, 'la respuesta es idéntica');
  for (const [p, method, body] of [['/dates/f1', 'GET'], ['/dates/f1', 'PUT', { name: 'x', day: '2026-01-01' }], ['/dates/f1', 'DELETE'], ['/claims/b:b1', 'PATCH', { who: 'yo' }]]) {
    const r = await call(L + p, { key: a.owner, method, body });
    assert.deepEqual([r.status, r.text], [404, '{"error":"No encontrado."}']);
  }

  // La nota acompaña a la reserva si el libro cambia de saga.
  await call(L + '/books/b1', { key: a.owner, method: 'PUT', body: book({ sagaId: 's1', vol: 2 }) });
  const g = (await call(L, { key: a.gift })).json();
  assert.deepEqual(g.claims.map(({ item, who, state, note }) => [item, who, state, note]), [['s:s1:2', 'Tía Secreta y Luis', 'bought', 'Nota oculta 2']]);
  assert.deepEqual(g.dates, [{ id: 'f1', name: 'Fiesta sorpresa', day: '1990-05-12', yearly: true }]);
  await G('/claims/s:s1:2', 'DELETE');
  await G('/claims/s:s1:2', 'PUT', { who: 'Otra' });
  assert.equal((await call(L, { key: a.gift })).json().claims[0].note, '', 'una reserva nueva no hereda la nota');
  await G('/dates/f1', 'DELETE');
  assert.deepEqual((await call(L, { key: a.gift })).json().dates, []);
});

test('la fecha de salida se valida y se conserva', async () => {
  const a = await create('F'), P = (o) => call(`/lib/${a.id}/books/x`, { key: a.owner, method: 'PUT', body: book(o) });
  const got = async () => (await call('/lib/' + a.id, { key: a.gift })).json().books[0].release;
  await P({ release: '2027-03-04' });
  assert.equal(await got(), '2027-03-04');
  await P({});
  assert.equal(await got(), '2027-03-04');
  await P({ release: '2027-02-30' });
  assert.equal(await got(), null);
});

test('entregado, reto y fecha de lectura llegan solo a quien deben', async () => {
  const a = await create('E'), L = '/lib/' + a.id, O = (p, method, body) => call(L + p, { key: a.owner, method, body }), G = (p, method, body) => call(L + p, { key: a.gift, method, body });
  await O('/books/x', 'PUT', book());
  await G('/claims/b:x', 'PUT', { who: 'Tía' });
  const before = (await O('')).text;
  assert.equal((await G('/claims/b:x', 'PATCH', { who: 'Tía', state: 'given' })).status, 200);
  assert.equal((await G('')).json().claims[0].state, 'given');
  assert.equal((await O('')).text, before, 'quien recibe el regalo no nota nada');

  assert.equal((await O('/goals/2027', 'PUT', { n: 20 })).status, 200);
  assert.equal((await O('/goals/2027', 'PUT', { n: 0 })).status, 400);
  assert.equal((await G('/goals/2027', 'PUT', { n: 5 })).status, 403);
  assert.deepEqual((await O('')).json().goals, { 2027: 20 });
  assert.ok(!('goals' in (await G('')).json()));
  await O('/goals/2027', 'PUT', { n: null });
  assert.deepEqual((await O('')).json().goals, {});

  const on = async (o) => { await O('/books/x', 'PUT', book({ status: 'have', ...o })); return (await O('')).json().books[0].readOn; };
  assert.equal(await on({ read: 'read', readOn: '2026-05-12' }), '2026-05-12');
  assert.ok(!('readOn' in (await G('')).json().books[0]));
  assert.equal(await on({ read: 'read' }), '2026-05-12', 'una versión anterior de la app no la borra');
  assert.equal(await on({ read: 'read', readOn: '2026' }), '2026');
  assert.equal(await on({ read: 'read', readOn: '2026-13-01' }), null);
  assert.equal(await on({ read: '', readOn: '2026' }), null);
});

test('un deseo borrado y vuelto a apuntar recupera su reserva sin que se note', async () => {
  const a = await create('R'), L = '/lib/' + a.id, O = (p, method, body) => call(L + p, { key: a.owner, method, body }), G = (p, method, body) => call(L + p, { key: a.gift, method, body });
  const items = async () => (await G('')).json().claims.map((c) => [c.item, c.who, c.note]).sort();
  await O('/books/con', 'PUT', book({ author: 'Madeline Miller' }));
  await O('/books/sin', 'PUT', book({ title: 'Emma' }));
  await G('/claims/b:con', 'PUT', { who: 'Tía', note: 'n', title: 'Circe' });
  const d = [await O('/books/con', 'DELETE'), await O('/books/sin', 'DELETE')];
  assert.equal(d[0].text, d[1].text);
  await O('/books/otro', 'PUT', book({ author: 'Otra Persona' }));
  assert.deepEqual(await items(), [['b:con', 'Tía', 'n']], 'otro libro con el mismo título no se la queda');
  const p = [await O('/books/con2', 'PUT', book({ created: 1 })), await O('/books/sin2', 'PUT', book({ title: 'Emma', created: 1 }))];
  assert.deepEqual(await items(), [['b:con2', 'Tía', 'n']]);
  assert.equal(p[0].text.replace('Circe', 'Emma'), p[1].text);
  await O('/books/con3', 'PUT', book());
  assert.deepEqual(await items(), [['b:con2', 'Tía', 'n']], 'una segunda copia no se la quita');
  // Las entregadas no pasan a un libro nuevo.
  await G('/claims/b:con2', 'PATCH', { who: 'Tía', state: 'given' });
  await O('/books/con2', 'DELETE');
  await O('/books/con4', 'PUT', book());
  assert.equal((await items())[0][0], 'b:con2');
});

test('dos móviles a la vez no se pisan', async () => {
  const a = await create('2'), L = '/lib/' + a.id, O = (p, method, body) => call(L + p, { key: a.owner, method, body });
  await O('/books/x', 'PUT', book({ status: 'have' }));
  const rs = await Promise.all([{ notes: 'firmado' }, { loan: { who: 'Luis', since: null } }, { rating: 4 }].map((b) => O('/books/x', 'PATCH', b)));
  assert.deepEqual(rs.map((r) => r.status), [200, 200, 200]);
  const b = (await O('')).json().books[0];
  assert.deepEqual([b.title, b.notes, b.loan.who, b.rating], ['Circe', 'firmado', 'Luis', 4]);
  assert.equal((await O('/books/nada', 'PATCH', { notes: 'x' })).status, 404);
  assert.equal((await call(L + '/books/x', { key: a.gift, method: 'PATCH', body: { notes: 'x' } })).status, 403);
  await O('/sagas/s', 'PUT', { name: 'S', author: 'A', total: 3 });
  await O('/sagas/s', 'PATCH', { total: null });
  assert.equal((await O('/sagas/s', 'PATCH', { total: 0 })).status, 400);
  const { name, author, total } = (await O('')).json().sagas[0];
  assert.deepEqual([name, author, total], ['S', 'A', null]);
});
