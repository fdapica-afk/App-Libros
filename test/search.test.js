import test from 'node:test';
import assert from 'node:assert/strict';
import { isbnOf, splitSaga, fromGoogle, fromOpenLibrary, fromEdition } from '../src/search.js';
import { volumesOf, sagasIn } from '../src/series.js';

test('reconoce ISBN con guiones y descarta títulos', () => {
  assert.equal(isbnOf('978-84-9838-266-2'), '9788498382662');
  assert.equal(isbnOf('84-9838-266-x'), '849838266X');
  assert.equal(isbnOf('1984'), null);
});
test('separa saga y tomo del título', () => {
  assert.deepEqual(splitSaga('El prisionero de Azkaban (Harry Potter 3)'), { title: 'El prisionero de Azkaban', saga: 'Harry Potter', vol: 3 });
  assert.deepEqual(splitSaga('El imperio final (Nacidos de la bruma, nº 1)'), { title: 'El imperio final', saga: 'Nacidos de la bruma', vol: 1 });
  assert.deepEqual(splitSaga('El imperio final (Nacidos de la bruma [Mistborn] 1)').vol, null);
  for (const t of ['Circe', '1984', 'Obras (1999)', 'Emma (Edición ilustrada)', 'Don Quijote (Edición 2015)', 'Circe [Spanish 2019]']) assert.equal(splitSaga(t).title, t);
});
test('lee una respuesta de Google Books', () => {
  const [b] = fromGoogle({ items: [{ volumeInfo: { title: 'Circe', authors: ['Madeline Miller'], publisher: 'AdN', publishedDate: '2019-03-14', description: 'x', industryIdentifiers: [{ type: 'ISBN_10', identifier: '1' }, { type: 'ISBN_13', identifier: '9780000000002' }], imageLinks: { thumbnail: 'http://books.google.com/a?id=1&edge=curl&zoom=1' } } }, {}] });
  assert.deepEqual([b.author, b.isbn, b.year, b.cover], ['Madeline Miller', '9780000000002', '2019', 'https://books.google.com/a?id=1&zoom=1']);
});
test('lee una respuesta de Open Library y prefiere la edición', () => {
  const [b] = fromOpenLibrary({ docs: [{ title: 'Circe', cover_i: 1, author_name: ['M'], editions: { docs: [{ title: 'Circe (es)', cover_i: 9, isbn: ['9780000000002'], publisher: ['AdN'], publish_date: ['Mar 2019'] }] } }] });
  assert.deepEqual([b.title, b.cover, b.publisher, b.year], ['Circe (es)', 'https://covers.openlibrary.org/b/id/9-L.jpg', 'AdN', '2019']);
});

test('lee una edición por ISBN y saca la saga de las notas', () => {
  const b = fromEdition({ title: 'Harry Potter y la piedra filosofal', notes: { value: 'Source title: Harry Potter y la piedra filosofal (Harry Potter 1) (Latin Spanish Edition)' }, publishers: ['Salamandra Bolsillo'], covers: [-1, 5], publish_date: 'Jun 01, 2010' }, ['J. K. Rowling'], '9788498382662');
  assert.deepEqual([b.title, b.saga, b.vol, b.year, b.cover], ['Harry Potter y la piedra filosofal', 'Harry Potter', 1, '2010', 'https://covers.openlibrary.org/b/id/5-L.jpg']);
  assert.equal(fromEdition({ title: 'Circe' }, [], '1').saga, '');
});

test('saca la saga de Open Library sin pisar la del título y salta tomos dobles', () => {
  const d = { key: 'w', title: 'Alas de sangre', author_name: ['R'], series_key: ['A', 'B'], series_name: ['Pack', 'Empíreo'], series_position: ['1-3', '1'] };
  const [b] = fromOpenLibrary({ docs: [d] });
  assert.deepEqual([b.saga, b.vol], ['Empíreo', 1]);
  assert.equal(fromOpenLibrary({ docs: [{ ...d, title: 'X (Otra 2)' }] })[0].saga, 'Otra');
});
test('ordena los tomos, prefiere títulos en español y la obra con más ediciones', () => {
  const w = (key, title, pos, n) => ({ key, title, edition_count: n, series_key: ['S'], series_position: [pos] });
  const v = volumesOf('S', [w('c', 'Ten', '10', 1), w('a', 'One', '1', 9), w('x', 'One bis', '1', 2), w('p', 'Pack', '1-2', 50), w('b', 'Two', '2', 3)], [{ key: 'a', editions: { docs: [{ title: 'Uno / One (Saga)', cover_i: 4 }] } }]);
  assert.deepEqual(v.map((x) => [x.vol, x.title, x.translated]), [[1, 'Uno', true], [2, 'Two', false], [10, 'Ten', false]]);
});

test('encuentra sagas por su nombre o por los libros que salen', () => {
  const d = (key, name, pos = '1') => ({ author_name: ['A'], series_key: [key], series_name: [name], series_position: [pos] });
  assert.deepEqual(sagasIn([d('H', 'Harry Potter')], [d('X', 'Otra'), d('H', 'Harry Potter')]).map((s) => s.key), ['H', 'X']);
  assert.deepEqual(sagasIn([], [{}, {}, {}, d('R', 'Ruido'), d('S', 'Hielo'), d('S', 'Hielo', '2')]).map((s) => s.name), ['Hielo']);
  assert.deepEqual(sagasIn([d('P', 'Pack', '1-3')], []), []);
});
