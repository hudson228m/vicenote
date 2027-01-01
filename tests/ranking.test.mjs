import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clasificar, desacuerdo, filtrar, media, normalizar, ordenar, resumenPersona } from '../js/ranking.js';
import { ordenarSugerencias } from '../js/catalogo.js';
import { portada, seParecen } from '../js/portadas.js';

const leer = f => JSON.parse(readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
const juego = (n, a, b = 0, c = 0, f = '') => ({ n, a, b, c, x: 0, y: 0, z: 0, f });

test('la media ignora a quien no ha puntuado', () => {
  assert.equal(media(juego('A', 8, 0, 6)), 7);
  assert.equal(media(juego('A', 0)), 0);
});

test('el desacuerdo necesita dos notas', () => {
  assert.equal(desacuerdo(juego('A', 9)), 0);
  assert.equal(desacuerdo(juego('A', 9, 0, 5)), 4);
});

test('a igual media gana el más reciente', () => {
  const r = clasificar({ 1: juego('Viejo', 8, 8, 8, '1999-01-01'), 2: juego('Nuevo', 8, 8, 8, '2020-01-01') });
  assert.deepEqual(ordenar(r, 'm').map(g => g.n), ['Nuevo', 'Viejo']);
});

test('medallas: 10 oros, 10 platas, 10 bronces y 10 descensos', () => {
  const r = clasificar(Object.fromEntries(Array.from({ length: 50 }, (_, i) => [i, juego('J' + i, 10 - i / 10)])));
  for (const m of ['ORO', 'PLATA', 'BRONCE', 'DESCENSO']) assert.equal(filtrar(r, { filtro: m }).length, 10, m);
});

test('con pocos juegos el descenso no pisa las medallas', () => {
  const r = clasificar(Object.fromEntries(Array.from({ length: 32 }, (_, i) => [i, juego('J' + i, 10 - i / 10)])));
  assert.equal(filtrar(r, { filtro: 'DESCENSO' }).length, 2);
});

test('los juegos sin nota quedan al final y sin puesto', () => {
  const r = clasificar({ 1: juego('Zeta', 0), 2: juego('Alfa', 0), 3: juego('Con nota', 1) });
  assert.deepEqual(ordenar(r, 'm').map(g => g.n), ['Con nota', 'Alfa', 'Zeta']);
  assert.equal(r.find(g => g.n === 'Zeta').puesto, 0);
});

test('buscar ignora tildes, mayúsculas y apóstrofos', () => {
  assert.equal(normalizar('Assassin´s Creed'), normalizar("ASSASSIN'S  creed"));
  const r = clasificar({ 1: juego('Indiana Jones y el Gran Círculo', 0) });
  assert.equal(filtrar(r, { texto: 'circulo' }).length, 1);
});

test('filtra por década', () => {
  const r = clasificar({ 1: juego('A', 1, 0, 0, '1998-01-01'), 2: juego('B', 1, 0, 0, '2001-01-01'), 3: juego('C', 1) });
  assert.deepEqual(filtrar(r, { decada: '1990' }).map(g => g.n), ['A']);
});

test('resumen por persona', () => {
  const r = clasificar({ 1: { ...juego('A', 8), x: 2 }, 2: juego('B', 6), 3: juego('C', 0, 9) });
  assert.deepEqual(resumenPersona(r, { nota: 'a', pasado: 'x' }), { puntuados: 2, media: 7, pasados: 1 });
});

test('una carátula de otro juego no se da por buena', () => {
  assert.ok(seParecen('Hollow Knight', 'Hollow Knight'));
  assert.ok(!seParecen('Until We Die', 'Dead Rising 2'));
  assert.ok(!seParecen('Hades', 'Hades II'));
  assert.ok(!seParecen('The Last of Us 2', 'The Last of Us'));
  assert.ok(seParecen('Diablo 4', 'Diablo IV'));
  assert.ok(seParecen('Warhammer 40K: Space Marine 2', 'Warhammer 40,000: Space Marine 2'));
});

test('la carátula guardada con el juego manda', () => {
  assert.equal(portada({ id: 'z', n: 'X', p: 'https://a/b.jpg', w: 'X' }).u, 'https://a/b.jpg');
  assert.equal(portada({ id: 'z', n: 'X', p: '' }), null);
  assert.equal(portada({ id: 'z', n: 'X', p: 'javascript:1' }), null);
  assert.equal(portada({ id: 'z', n: 'X' }), undefined);
});

test('las sugerencias ponen delante lo que empieza igual y es más conocido', () => {
  const s = (nombre, fama, ...alias) => ({ nombre, fama, nombres: [nombre, ...alias] });
  const r = ordenarSugerencias([s('Bandas del Doom', 90), s('Doom', 2), s('Doom Eternal', 30), s('Doom', 60), s('Quake', 80)], 'doom');
  assert.deepEqual(r.map(x => x.nombre + x.fama), ['Doom60', 'Doom Eternal30', 'Doom2', 'Bandas del Doom90']);
  assert.equal(ordenarSugerencias([s('Grand Theft Auto V', 70, 'GTA 5')], 'gta').length, 1);
});

test('juegos.json y data/portadas.json están sanos', () => {
  const datos = leer('juegos.json'), portadas = leer('data/portadas.json');
  for (const [id, g] of Object.entries(datos)) {
    assert.ok(g.n, id);
    for (const k of ['a', 'b', 'c']) assert.ok(g[k] >= 0 && g[k] <= 10, `${id}.${k}`);
  }
  for (const [id, p] of Object.entries(portadas)) assert.ok(p.n && (p.u === null || p.u.startsWith('https://')), id);
});
