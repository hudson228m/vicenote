// Sugerencias de nombres en directo desde Wikidata: no hay ninguna lista guardada,
// así que un juego nuevo aparece en cuanto alguien lo da de alta allí.
import { normalizar } from './ranking.js';

const API = 'https://www.wikidata.org/w/api.php?origin=*&format=json&';
// Videojuego, remake, recopilación, expansión y expansión independiente.
const TIPOS = 'haswbstatement:' + ['Q7889', 'Q4393107', 'Q16070115', 'Q209163', 'Q65963104'].map(q => 'P31=' + q).join('|');
const ES_JUEGO = /v[ií]deojuego|video game/i;
const cache = new Map();

async function pedir(parametros, signal) {
  const r = await fetch(API + new URLSearchParams(parametros), { signal });
  if (!r.ok) throw new Error('Wikidata respondió ' + r.status);
  return r.json();
}

/** Primero lo que empieza por lo escrito, luego lo que lo contiene; a igualdad, lo más conocido. */
export function ordenarSugerencias(lista, texto) {
  const t = normalizar(texto);
  const nivel = s => Math.min(...s.nombres.map(n => {
    const x = normalizar(n);
    return x === t ? 0 : x.startsWith(t) ? 1 : x.includes(' ' + t) ? 2 : t.split(' ').every(p => x.includes(p)) ? 3 : 4;
  }));
  return lista.map(s => ({ s, n: nivel(s) })).filter(x => x.n < 4)
    // El nombre exacto solo adelanta si el juego es conocido: «gta» no debe dar un juego perdido.
    .sort((a, b) => (Math.max(a.n, 1) - Math.max(b.n, 1)) || b.s.fama - a.s.fama || a.n - b.n)
    .map(x => x.s);
}

export async function sugerir(texto, signal) {
  const t = texto.trim(), clave = normalizar(t);
  if (clave.length < 2) return [];
  if (cache.has(clave)) return cache.get(clave);

  // El comodín con una sola letra no da resultados: «elden r» se busca como «elden».
  const palabras = t.replace(/[^\p{L}\p{N}' ]+/gu, ' ').trim().split(/\s+/);
  if (palabras.length > 1 && palabras.at(-1).length === 1 && !/\d/.test(palabras.at(-1))) palabras.pop();
  const [porTexto, porPrefijo] = await Promise.all([
    pedir({ action: 'query', list: 'search', srnamespace: 0, srlimit: 20, srprop: '', srsearch: `${palabras.join(' ')}* ${TIPOS}` }, signal),
    pedir({ action: 'wbsearchentities', search: t, language: 'es', uselang: 'es', type: 'item', limit: 20 }, signal),
  ]);
  const seguros = new Set((porTexto.query?.search || []).map(x => x.title));
  const ids = [...new Set([...seguros, ...(porPrefijo.search || []).map(x => x.id)])].slice(0, 50);
  if (!ids.length) return [];

  const { entities = {} } = await pedir({
    action: 'wbgetentities', ids: ids.join('|'), props: 'labels|aliases|descriptions|sitelinks', languages: 'es|en|mul',
  }, signal);
  const lista = Object.values(entities).flatMap(e => {
    const en = (e.labels?.en || e.labels?.mul)?.value, nombre = e.labels?.es?.value || en;
    const textos = Object.values(e.descriptions || {}).map(d => d.value).join(' ');
    if (!nombre || !(seguros.has(e.id) || ES_JUEGO.test(textos))) return [];
    if (/personaje|character|saga|serie de|series|franquicia|franchise|desarrollador|developer|empresa|company/i.test(textos)) return [];
    if (/soundtrack|banda sonora|(deluxe|collector's|gold|ultimate|limited) edition/i.test(nombre)) return [];
    return [{
      id: e.id, nombre, en: en || nombre, anio: (/\b(19|20)\d\d\b/.exec(textos) || [''])[0],
      articulo: e.sitelinks?.enwiki?.title || '', fama: Object.keys(e.sitelinks || {}).length,
      nombres: [nombre, en, ...Object.values(e.aliases || {}).flat().map(a => a.value)].filter(Boolean),
    }];
  });
  const res = ordenarSugerencias(lista, t).slice(0, 8);
  cache.set(clave, res);
  return res;
}
