// Cálculos puros: sin DOM ni red, para poder probarlos con `node --test`.
const NOTAS = ['a', 'b', 'c'];

const puestas = g => NOTAS.map(k => Number(g[k])).filter(n => n > 0);

export function media(g) {
  const v = puestas(g);
  return v.length ? v.reduce((s, n) => s + n, 0) / v.length : 0;
}

/** Distancia entre la nota más alta y la más baja. 0 si hay menos de dos notas. */
export function desacuerdo(g) {
  const v = puestas(g);
  return v.length > 1 ? Math.max(...v) - Math.min(...v) : 0;
}

function medalla(i, total) {
  if (i < 10) return 'ORO';
  if (i < 20) return 'PLATA';
  if (i < 30) return 'BRONCE';
  return i >= Math.max(30, total - 10) ? 'DESCENSO' : '';
}

/** Convierte el JSON { id: juego } en una lista con media, puesto y medalla. */
export function clasificar(datos) {
  const juegos = Object.entries(datos)
    .filter(([, g]) => g && g.n && !g.borrado)
    .map(([id, g]) => ({ ...g, id, media: media(g), desacuerdo: desacuerdo(g), puesto: 0, medalla: '' }));
  const conNota = juegos.filter(g => g.media > 0)
    .sort((p, q) => q.media.toFixed(2) - p.media.toFixed(2) || (q.f || '').localeCompare(p.f || ''));
  conNota.forEach((g, i) => { g.puesto = i + 1; g.medalla = medalla(i, conNota.length); });
  return juegos;
}

/** Minúsculas, sin tildes ni signos: «Assassin´s» y «assassin's» coinciden. */
export const normalizar = t => String(t).normalize('NFD').replace(/[\u0300-\u036f'´`’.]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export const anio = g => (/^\d{4}/.exec(g.f || '') || [''])[0];

export function filtrar(juegos, { texto = '', filtro = '', decada = '' } = {}) {
  const t = normalizar(texto);
  return juegos.filter(g =>
    (!t || normalizar(g.n).includes(t)) &&
    (!filtro || (filtro === 'con' ? g.media > 0 : filtro === 'sin' ? !g.media : g.medalla === filtro)) &&
    (!decada || anio(g).slice(0, 3) === decada.slice(0, 3)));
}

export function ordenar(juegos, orden) {
  const nombre = (p, q) => p.n.localeCompare(q.n, 'es', { numeric: true });
  const puesto = (p, q) => (p.puesto || Infinity) - (q.puesto || Infinity) || nombre(p, q);
  const reglas = {
    n: nombre,
    f: (p, q) => (q.f || '').localeCompare(p.f || '') || nombre(p, q),
    d: (p, q) => q.desacuerdo - p.desacuerdo || nombre(p, q),
  };
  for (const k of NOTAS) reglas[k] = (p, q) => (q[k] || 0) - (p[k] || 0) || nombre(p, q);
  // Infinity - Infinity es NaN, y NaN || nombre() cae en el nombre: es lo que queremos.
  return [...juegos].sort(reglas[orden] || puesto);
}

export function resumenPersona(juegos, { nota, pasado }) {
  const v = juegos.map(g => Number(g[nota])).filter(n => n > 0);
  return {
    puntuados: v.length,
    media: v.length ? v.reduce((s, n) => s + n, 0) / v.length : 0,
    pasados: juegos.filter(g => Number(g[pasado]) > 0).length,
  };
}
