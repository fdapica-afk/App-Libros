import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { epoca, EPOCAS } from '../public/epoca.js';

test('cada fecha tiene su época', () => {
  for (const [dia, e] of [['2026-12-25', 'navidad'], ['2027-01-06', 'navidad'], ['2027-01-07', 'invierno'], ['2027-02-03', 'invierno'], ['2027-02-04', 'carnaval'], ['2027-02-14', 'carnaval'], ['2027-02-15', 'invierno'],
    ['2028-02-24', 'carnaval'], ['2027-03-20', 'invierno'], ['2027-03-21', 'primavera'], ['2027-04-23', 'libro'], ['2027-04-24', 'primavera'], ['2027-06-21', 'verano'], ['2027-09-22', 'verano'], ['2027-09-23', 'otono'],
    ['2027-10-31', 'halloween'], ['2027-11-02', 'otono'], ['2027-12-01', 'navidad']]) assert.equal(epoca(new Date(`${dia}T12:00`)), e, dia);
});

test('cada época tiene sus dibujos y sus colores', () => {
  const css = readFileSync('public/style.css', 'utf8');
  for (const [e, adornos] of Object.entries(EPOCAS)) {
    assert.ok(css.includes(`.e-${e}{`), e);
    for (const n of [`guirnalda-${e}`, `canto-${e}`, ...adornos.map((a) => a[0])]) assert.ok(existsSync(`public/deco/${n}.svg`), n);
  }
  for (const [, f] of css.matchAll(/url\((deco\/[^)]+)\)/g)) assert.ok(existsSync(`public/${f}`), f);
});
