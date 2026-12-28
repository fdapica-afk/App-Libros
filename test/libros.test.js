import test from 'node:test';
import assert from 'node:assert/strict';
import { sameBook, sagaTyped, changes } from '../public/libros.js';

test('reconoce el mismo libro por ISBN o por título y autor', () => {
  const a = { title: 'Alas de sangre', author: 'Rebecca Yarros', isbn: '978-84-08-27999-0' };
  assert.ok(sameBook(a, { title: 'Otro título', isbn: '9788408279990' }));
  assert.ok(sameBook(a, { title: 'ALAS DE SANGRE.', author: 'Yarros, Rebecca' }));
  assert.ok(sameBook(a, { title: 'Alas de sangre', author: '' }));
  assert.ok(!sameBook(a, { title: 'Alas de sangre', author: 'Otra Persona' }));
  assert.ok(!sameBook({ title: '', isbn: '' }, { title: '', isbn: '' }));
});
test('el nombre de una saga no es el de su autor', () => {
  assert.equal(sagaTyped('brandon sanderson', 'Brandon Sanderson'), '');
  assert.equal(sagaTyped('nacidos de la bruma sanderson', 'Brandon Sanderson'), 'nacidos de la bruma');
});
test('solo cuenta lo que cambia', () => {
  assert.deepEqual(changes({ id: 'x', notes: '', cover: null, rating: 3, loan: { who: 'Luis' } }, { cover: '', rating: null, loan: { who: 'Luis' } }), { rating: null });
});
