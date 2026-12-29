import test from 'node:test';
import assert from 'node:assert/strict';
import { coversIn, lookup, spanishCovers } from '../src/portadas.js';
import { byKey } from '../src/catalogo.js';
import { merge } from '../src/series.js';

const ed = (title, cover_i, language = ['spa']) => ({ docs: [{ title, cover_i, language }] });
const docs = [
  { key: '/en', title: 'The Wicked King', author_name: ['Holly Black'], cover_i: 1, language: ['eng'], editions: ed('The Wicked King', 1, ['eng']) },
  { key: '/es', title: 'El rey malvado', author_name: ['Holly Black', 'Jaime Valero'], cover_i: 2, language: ['spa'], editions: ed('El rey malvado', 2) },
  { key: '/x', title: 'El rey malvado', author_name: ['Otra Persona'], cover_i: 3, language: ['spa'] },
];

test('elige la portada de la edición en español', () => {
  assert.deepEqual(spanishCovers(docs, ['El rey malvado'], 'Holly Black'), [2]);
  const box = { title: 'Caraval / Legendary / Finale', author_name: ['Stephanie Garber'], cover_i: 5, language: ['spa'], editions: ed('Estuche trilogía "Caraval"', 6) };
  assert.deepEqual(spanishCovers([box, { ...box, editions: undefined }], ['Caraval'], 'Stephanie Garber'), [], 'un estuche no es el libro');
  assert.match(merge(byKey('aire'), docs, docs).find((v) => v.vol === 2).cover, /\/2-L/);
});

test('sabe qué buscar y respeta los ejemplares en otro idioma', () => {
  const b = { title: 'The Wicked King', author: 'Holly Black' };
  assert.deepEqual(lookup(b).titles, ['El rey malvado']);
  assert.deepEqual(lookup({ title: '', author: '', saga: 'Los habitantes del aire', vol: 2 }).titles, ['El rey malvado']);
  assert.equal(lookup({ ...b, isbn: '9780316310352' }), null);
  assert.ok(lookup({ ...b, title: 'El rey malvado', isbn: '9788417390624' }));
  assert.equal(lookup({ title: 'Sin autor', author: '' }), null);
});

test('mira todas las ediciones de la obra', () => {
  const es = [{ key: '/languages/spa' }], l = { titles: ['Romper el hielo'], translated: true };
  assert.deepEqual(coversIn([{ title: 'Romper el Hielo (Edicion Especial) / Icebreaker (Special Edition)', languages: es }, { title: 'Romper el hielo', covers: [-1, 7, 8], languages: es }, { title: 'Icebreaker', covers: [9], languages: es }, { title: 'Romper el hielo', covers: [4] }], l), [7, 8, 4]);
});

test('la portada elegida a mano en el catálogo va primero', () => {
  assert.equal(lookup({ title: 'El día de la Trilla', author: 'Rebecca Yarros' }).own, 15262261);
  assert.match(merge(byKey('empireo'), docs, docs).find((v) => v.vol === 3.5).cover, /\/15262261-L/);
});
