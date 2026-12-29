import test from 'node:test';
import assert from 'node:assert/strict';
import OWN from '../src/sinopsis.json' with { type: 'json' };
import { best, clean, languageOf, ownSynopsis, subject } from '../src/sinopsis.js';

test('las sinopsis propias están en español y se encuentran por el título español o el original', () => {
  for (const [who, title, text] of OWN) {
    assert.equal(languageOf(text), 'es', title);
    const s = subject({ title, author: who });
    assert.equal(ownSynopsis(s.titles, s.author), text, title);
  }
  assert.equal(new Set(OWN.map(([a, t]) => a + t)).size, OWN.length);
  const s = subject({ title: 'Onyx Storm', author: 'Rebecca Yarros', isbn: '9781649374189' });
  assert.match(ownSynopsis(s.titles, s.author), /Violet/);
  const vol = subject({ title: '', saga: 'Empíreo', author: 'Rebecca Yarros', vol: 3.5 });
  assert.match(ownSynopsis(vol.titles, vol.author), /Trilla/);
  assert.equal(ownSynopsis(['After'], 'Otra Persona'), '');
});

test('mira el idioma del texto y descarta los de la edición', () => {
  assert.equal(languageOf('Nick en Charlie waren beste vrienden, maar één spontane kus heeft alles veranderd.'), '');
  assert.equal(languageOf('The girl who lived in the house and wanted to leave it for the city with her sister'), 'en');
  const plot = 'Una chica encuentra un dragón. '.repeat(10), promo = `NO TE PIERDAS LA EDICIÓN COLECCIONISTA. ${plot}`;
  assert.equal(best([promo, plot, 'corto']), plot);
  assert.equal(best(['corto']), '');
});

test('limpia el formato de Open Library', () => {
  assert.equal(clean({ value: '**Hola** [mundo](http://x.y)\r\n\r\n\r\n\r\n<b>Adiós</b>\n----------\nAlso in: x' }), 'Hola mundo\n\nAdiós');
  assert.equal(clean(undefined), '');
});
