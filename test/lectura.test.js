import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { propuestas } from '../public/proximos.js';
import { resumen, ritmo } from '../public/lectura.js';

const list = JSON.parse(readFileSync('public/lanzamientos.json', 'utf8'));

test('la lista de lanzamientos está bien escrita', () => {
  for (const l of list) {
    assert.ok(l.saga.length && l.autor && l.titulo && typeof l.tomo === 'number', l.titulo);
    assert.match(l.dia, /^20\d\d-\d\d-\d\d$/);
    assert.ok(new Date(l.dia).toISOString().startsWith(l.dia));
  }
});

test('propone los tomos anunciados de las sagas de la biblioteca', () => {
  const s = [{ id: 'a', name: 'ACOTAR', author: '' }, { id: 'b', name: 'Saga Carl el mazmorrero', author: 'Matt Dinniman' }, { id: 'c', name: 'Belladonna', author: 'Otra Persona' }], p = (books, day = '2026-12-28', off) => propuestas(list, s, books, day, off).map((x) => [x.s.id, x.tomo]);
  assert.deepEqual(p([]), [['a', 7], ['b', 7]]);
  assert.deepEqual(p([{ sagaId: 'a', vol: 7, status: 'have' }]), [['b', 7]]);
  assert.deepEqual(p([{ sagaId: 'a', vol: 7, status: 'want', release: '2027-01-13' }]), [['b', 7]]);
  assert.deepEqual(p([{ sagaId: 'a', vol: 7, status: 'none', release: '2027-02-01' }]), [['a', 7], ['b', 7]], 'si cambia la fecha, lo vuelve a proponer');
  assert.deepEqual(p([], '2027-01-14'), [['b', 7]]);
  assert.deepEqual(p([], '2026-12-28', propuestas(list, s, [], '2026-12-28').slice(0, 1).map((x) => x.clave)), [['b', 7]]);
});

test('resume el año y mide el reto', () => {
  const B = (o) => ({ read: 'read', author: 'A', title: 't', ...o }), books = [B({ sagaId: 's', vol: 1, readOn: '2025' }), B({ sagaId: 's', vol: 2, readOn: '2026-03-01', rating: 5 }), B({ readOn: '2026', rating: 3 }), B({ readOn: null }), B({ read: 'reading', readOn: null, author: 'B' })];
  const r = resumen(books, [{ id: 's', name: 'S', total: 2 }, { id: 'z', name: 'Z', total: null }], 2026);
  assert.deepEqual([r.read.length, r.months[2], r.author, r.best.length, r.done.map((s) => s.name)], [2, 1, { name: 'A', n: 2 }, 1, ['S']]);
  assert.deepEqual(resumen(books, [{ id: 's', total: 2 }], 2025).done, []);
  assert.equal(ritmo(20, 20, 2026), '¡Reto conseguido!');
  assert.match(ritmo(5, 10, 2026, new Date(2026, 6, 3)), /justo al ritmo/);
  assert.match(ritmo(2, 12, 2026, new Date(2026, 6, 3)), /por detrás/);
  assert.match(ritmo(0, 12, 2027, new Date(2026, 6, 3)), /1 de enero de 2027/);
});

test('no confunde con un tomo anunciado otro libro del mismo título', () => {
  const s = [{ id: 'c', name: 'Belladonna', author: 'Adalyn Grace' }], p = (author, status) => propuestas(list, s, [{ title: 'Holly', author, status }], '2026-12-28').map((x) => !!x.book);
  assert.deepEqual(p('Stephen King', 'have'), [false]);
  assert.deepEqual(p('Adalyn Grace', 'want'), [true]);
  assert.deepEqual(p('Adalyn Grace', 'have'), []);
});
