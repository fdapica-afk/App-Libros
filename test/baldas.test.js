import test from 'node:test';
import assert from 'node:assert/strict';
import { colocar, juntos } from '../public/baldas.js';

const pack = (s) => juntos([...s].map((g, i) => ({ g: g === '.' ? i : g, w: 100 })), (b) => b.g);
const show = (s, reserva) => colocar(pack(s), { ancho: 316, hueco: 8, reserva }).map((r) => r.items.map((i) => (typeof i.g === 'number' ? '.' : i.g)).join(''));

test('una saga que cabe en una balda no se parte', () => {
  assert.deepEqual(show('..GGGHHH'), ['..', 'GGG', 'HHH']);
  assert.deepEqual(show('.GG.'), ['.GG', '.']);
  assert.deepEqual(show('..GGGHHH', (k) => (k === 1 ? 60 : 0)), ['..', 'GGG', 'HHH'], 'el adorno no parte una saga');
  assert.deepEqual(show('......', (k) => (k === 1 ? 60 : 0)), ['...', '..', '.'], 'los sueltos dejan sitio al adorno');
});

test('una saga larga empieza en balda nueva y sigue debajo sin nada en medio', () => {
  assert.deepEqual(show('.GGGGG.'), ['.', 'GGG', 'GG.']);
});

test('los tomos de una saga se juntan aunque la lista los traiga separados, y el límite no la corta', () => {
  assert.deepEqual(show('G.G'), ['GG.']);
  assert.deepEqual(juntos(['a', 'b', 'b', 'b', 'c'], (x) => x, 2), [['a'], ['b', 'b', 'b']]);
});
