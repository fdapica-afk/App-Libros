import test from 'node:test';
import assert from 'node:assert/strict';
import { remoteCover } from '../src/covers.js';

const fake = (status, type) => async (url) => { fake.url = url; return new Response('x', { status, headers: { 'content-type': type } }); };
const OL = 'https://covers.openlibrary.org/b/id/5-L.jpg';

test('sirve portadas de Open Library y Google', async () => {
  const r = await remoteCover(OL, fake(200, 'image/jpeg'));
  assert.equal(r.headers.get('content-type'), 'image/jpeg');
  assert.equal(fake.url, OL + '?default=false');
  assert.ok(await remoteCover('https://books.google.com/books/content?id=1&img=1', fake(200, 'image/png')));
});
test('rechaza otras direcciones y lo que no sea una imagen', async () => {
  const never = () => assert.fail('no debe pedirse');
  for (const u of ['', 'http://covers.openlibrary.org/b/id/5-L.jpg', 'https://malo.example/b/id/5-L.jpg', 'https://covers.openlibrary.org.malo.example/b/id/5-L.jpg', 'https://books.google.com@malo.example/books/', 'https://covers.openlibrary.org/otra']) assert.equal(await remoteCover(u, never), null);
  assert.equal(await remoteCover(OL, fake(200, 'image/svg+xml')), null);
  assert.equal(await remoteCover(OL, fake(200, 'text/html')), null);
  assert.equal(await remoteCover(OL, fake(404, 'image/jpeg')), null);
});
