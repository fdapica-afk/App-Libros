import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byKey, inSpanish, matching, named, volumesTitled } from '../src/catalogo.js';
import { merge } from '../src/series.js';
import { withCatalogue } from '../src/search.js';
import extras from '../src/extras.json' with { type: 'json' };
import fixes from '../src/ajustes.json' with { type: 'json' };
import wikidata from '../src/catalogo.json' with { type: 'json' };

const first = (q) => matching(q)[0]?.name;

test('encuentra sagas por su nombre en español, el original o el título de un tomo', () => {
  assert.equal(first('los chicos de tommen'), 'Los chicos de Tommen');
  assert.equal(first('Tommen'), 'Los chicos de Tommen');
  assert.equal(first('Boys of Tommen'), 'Los chicos de Tommen');
  assert.equal(first('binding 13'), 'Los chicos de Tommen');
  assert.equal(first('crepusculo'), 'Crepúsculo');
  assert.equal(first('memorias de idhun'), 'Memorias de Idhún');
  assert.deepEqual(matching('la'), []);
  assert.deepEqual(matching('zzzz no existe'), []);
});

test('no confunde dos sagas de nombre parecido', () => {
  assert.equal(named('La Reina Roja', 'Victoria Aveyard').key, 'aveyard');
  assert.equal(named('Reina roja', 'Juan Gómez-Jurado').key, 'reinaroja');
});

test('un libro recibe la saga en español y conserva el otro nombre', () => {
  const b = inSpanish({ title: 'Keeping 13', author: 'Chloe Walsh', saga: '', vol: null });
  assert.deepEqual([b.saga, b.sagaAlt, b.vol], ['Los chicos de Tommen', 'Boys of Tommen', 2]);
  const t = inSpanish({ title: 'Luna nueva', author: 'Stephenie Meyer', saga: 'Twilight', vol: 2 });
  assert.deepEqual([t.saga, t.sagaAlt, t.vol], ['Crepúsculo', 'Twilight', 2]);
  assert.equal(inSpanish({ title: 'Eclipse', author: 'Otra Persona', saga: '', vol: null }).saga, '');
});

test('los tomos llevan portada y se añaden los que falten', () => {
  const doc = (key, title, vol, cover_i) => ({ key, title, author_name: ['Stephenie Meyer'], cover_i, series_key: ['OL1L'], series_name: ['The Twilight Saga'], series_position: [vol] });
  const s = { ...byKey('Q44523'), vols: byKey('Q44523').vols.slice(0, 2) };
  const v = merge(s, [doc('/a', 'Twilight', '1', 11), doc('/b', 'Eclipse', '3', 33), doc('/c', 'Extra', '1.5', 5)], [{ key: '/a', editions: { docs: [{ title: 'Crepúsculo', cover_i: 12 }] } }]);
  assert.deepEqual(v.map((x) => [x.vol, x.title]), [[1, 'Crepúsculo'], [2, 'Luna nueva'], [3, 'Eclipse']]);
  assert.match(v[0].cover, /\/12-L\.jpg$/);
  assert.equal(v[1].cover, '');
});

test('el catálogo está bien formado', () => {
  const keys = new Set();
  for (const [key, name, , author, vols] of [...extras, ...wikidata]) {
    assert.ok(name && author && vols.length > 1 && !/^OL/.test(key) && !keys.has(key), key);
    keys.add(key);
    assert.equal(new Set(vols.map((v) => v[0])).size, vols.length, key);
    assert.ok(vols.every(([n, es, en]) => typeof n === 'number' && (es || en)), key);
  }
});

test('un tomo del catálogo sale en la búsqueda aunque el buscador externo no lo tenga', () => {
  const [b] = volumesTitled('el dia de la trilla');
  assert.deepEqual([b.title, b.author, b.saga, b.vol], ['El día de la Trilla', 'Rebecca Yarros', 'Empíreo', 3.5]);
  assert.equal(first('el dia de la trilla'), 'Empíreo');
  const other = { title: 'Otro', author: 'Otra', saga: '', vol: null };
  assert.deepEqual(withCatalogue([b], [other]).map((x) => x.title), ['El día de la Trilla', 'Otro']);
  assert.equal(withCatalogue([b], [{ ...b, title: 'EL DIA DE LA TRILLA', isbn: '1' }]).length, 1, 'no se repite');
  const v = merge(byKey('empireo'), [], []);
  assert.deepEqual(v.map((x) => x.vol), [1, 2, 3, 3.5]);
  assert.match(v[3].cover, /^https:\/\/covers\.openlibrary\.org\/b\/id\//);
});

test('los ajustes añaden, corrigen y quitan tomos', () => {
  const vols = (k) => byKey(k).vols.map((v) => v[0]);
  assert.deepEqual(vols('Q45875'), [1, 2, 3, 4, 5]);
  assert.deepEqual(vols('Q11835640'), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(first('la seleccion'), 'La Selección');
  for (const [t, saga, vol] of [['la espada de la asesina', 'Trono de cristal', 0.5], ['La cara norte del corazón', 'Trilogía del Baztán', 0], ['danzante del filo', 'El archivo de las tormentas', 2.5], ['Fearful', 'Powerless', 3.5]])
    assert.deepEqual(volumesTitled(t).map((b) => [b.saga, b.vol])[0], [saga, vol]);
  const winds = { key: '/w', title: 'The Winds of Winter', author_name: ['George R. R. Martin'], series_key: ['OL9L'], series_name: ['A Song of Ice and Fire'], series_position: ['6'] };
  assert.deepEqual(merge(byKey('Q45875'), [winds], []).map((v) => v.vol), [1, 2, 3, 4, 5], 'no vuelve por Open Library');
  for (const [k, f] of Object.entries(fixes)) assert.ok(byKey(k) && [...(f.poner || [])].every((v) => typeof v[0] === 'number' && (v[1] || v[2])), k);
});
