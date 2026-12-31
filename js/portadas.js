import { almacen } from './datos.js';
import { normalizar } from './ranking.js';

// data/portadas.json: { id: { n: nombre revisado, t: artículo o s: id de Steam, u: imagen } } o { n, u: null } si no hay carátula.
let mapa = {};
const CACHE = 'portadas-v1';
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
  const p = mapa[g.id];
  // Si alguien corrige el nombre, la carátula sirve mientras el artículo siga siendo el suyo.
  if (p && (p.n === g.n || (p.t && seParecen(g.n, p.t)))) return p.u ? p : null;
  return cache[g.n];
}

const palabras = t => normalizar(t).replace(/\(.*?\)/g, '').split(/[^a-z0-9]+/).filter(Boolean);
/** Evita dar por buena la primera respuesta si habla de otro juego. */
export function seParecen(nombre, titulo) {
  const a = palabras(nombre), b = new Set(palabras(titulo));
  return a.length > 0 && a.filter(p => b.has(p)).length / a.length >= 0.7;
}

async function buscar(g) {
  const p = new URLSearchParams({
    action: 'query', format: 'json', origin: '*', generator: 'search', gsrlimit: '5', prop: 'pageimages|description',
    piprop: 'thumbnail', pithumbsize: '500', pilicense: 'any', gsrsearch: g.n + ' video game',
  });
  const r = await fetch('https://en.wikipedia.org/w/api.php?' + p);
  if (!r.ok) throw new Error('Wikipedia respondió ' + r.status);
  const paginas = Object.values((await r.json()).query?.pages || {}).sort((x, y) => x.index - y.index);
  const h = paginas.find(x => x.thumbnail && /game/i.test(x.description || '') && seParecen(g.n, x.title));
  return h ? { t: h.title, u: h.thumbnail.source.split('?')[0] } : null;
}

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
