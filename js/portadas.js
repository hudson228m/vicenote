import { almacen } from './datos.js';
import { normalizar } from './ranking.js';

// data/portadas.json: { id: { n: nombre revisado, t: artículo o s: id de Steam, u: imagen } } o { n, u: null } si no hay carátula.
let mapa = {};
const CACHE = 'portadas-v2';
let cache = {};
try { cache = JSON.parse(almacen.leer(CACHE)) || {}; } catch { cache = {}; }

export async function cargarPortadas() {
  try {
    const r = await fetch('data/portadas.json');
    if (r.ok) mapa = await r.json();
  } catch { /* sin carátulas revisadas: se buscan una a una */ }
}

/** Carátula conocida, null si se sabe que no hay, undefined si falta buscarla. */
export function portada(g) {
  // Lo que se guardó con el juego manda; vacío significa «sin carátula» a propósito.
  if (typeof g.p === 'string') return g.p.startsWith('https://') ? { u: g.p, t: g.w } : null;
  const p = mapa[g.id];
  // Si alguien corrige el nombre, la carátula sirve mientras el artículo siga siendo el suyo.
  if (p && (p.n === g.n || (p.t && seParecen(g.n, p.t)))) return p.u ? p : null;
  return cache[g.n];
}

const ROMANOS = { ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9' };
const palabras = t => normalizar(t.replace(/\(.*?\)/g, '').replace(/40,000/g, '40k'))
  .split(/[^a-z0-9]+/).filter(Boolean).map(p => ROMANOS[p] || p);
const numeros = ps => [...new Set(ps.filter(p => /^\d+$/.test(p)))].sort().join();

/** Mismo juego: comparten casi todas las palabras y el número de entrega («Hades» no es «Hades II»). */
export function seParecen(nombre, titulo) {
  const a = palabras(nombre), b = palabras(titulo);
  return a.length > 0 && numeros(a) === numeros(b) && a.filter(p => b.includes(p)).length / a.length >= 0.7;
}

const WIKI = 'https://en.wikipedia.org/w/api.php?';
const PEDIR = {
  action: 'query', format: 'json', origin: '*', redirects: '1', prop: 'pageimages|description',
  piprop: 'thumbnail', pithumbsize: '500', pilicense: 'any', pilimit: '10',
};
async function consultar(extra) {
  const r = await fetch(WIKI + new URLSearchParams({ ...PEDIR, ...extra }));
  if (!r.ok) throw new Error('Wikipedia respondió ' + r.status);
  return Object.values((await r.json()).query?.pages || {}).filter(x => x.thumbnail).sort((x, y) => x.index - y.index);
}
const NO_ES_JUEGO = /series|franchise|award|character|music|soundtrack|genre|company|developer|publisher|element|ceremon/i;

/**
 * Hasta cuatro carátulas posibles. `segura` marca las que coinciden con el nombre, que van primero.
 * Con `articulo` (el juego se eligió de la lista) manda la carátula de ese artículo exacto.
 */
export async function buscarOpciones(nombre, articulo) {
  const [exactas, halladas] = await Promise.all([
    articulo ? consultar({ titles: articulo }) : [],
    consultar({ generator: 'search', gsrlimit: '10', gsrsearch: nombre + ' video game' }),
  ]);
  const opcion = (x, segura) => ({ t: x.title, u: x.thumbnail.source.split('?')[0], segura });
  const igual = x => palabras(x.t).join() === palabras(nombre).join();
  const otras = halladas
    .filter(x => /game|shooter/i.test(x.description || '') && !NO_ES_JUEGO.test(x.description))
    .map(x => opcion(x, !articulo && seParecen(nombre, x.title)))
    .sort((x, y) => igual(y) - igual(x) || y.segura - x.segura);
  return [...exactas.map(x => opcion(x, true)), ...otras]
    .filter((o, i, l) => l.findIndex(x => x.u === o.u) === i).slice(0, 4);
}

const buscar = async g => (await buscarOpciones(g.n)).find(o => o.segura) || null;

// De una en una, para no saturar Wikipedia al bajar por la lista.
let cola = Promise.resolve();
export function resolver(g) {
  cola = cola.then(async () => {
    const ya = portada(g);
    if (ya !== undefined) return ya;
    try {
      cache[g.n] = await buscar(g);
      almacen.guardar(CACHE, JSON.stringify(cache));
      return cache[g.n];
    } catch { return null; }
  });
  return cola;
}
