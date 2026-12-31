import { PERSONAS, MEDALLAS } from './config.js';
import { almacen, cargar, guardar } from './datos.js';
import { anio, clasificar, filtrar, normalizar, ordenar, resumenPersona } from './ranking.js';
import { sugerir } from './catalogo.js';
import { buscarOpciones, cargarPortadas, portada, resolver } from './portadas.js';

const $ = id => document.getElementById(id);

/** Crea un elemento. Los textos entran como texto, nunca como HTML. */
function el(etiqueta, props = {}, ...hijos) {
  const e = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'clase') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...hijos.filter(h => h !== null && h !== undefined && h !== false));
  return e;
}

const fmt = n => (Number(n) > 0 ? Number(n).toFixed(2).replace('.', ',') : '–');
const fechaLarga = f => (/^\d{4}-\d\d-\d\d$/.test(f || '') ? f.split('-').reverse().join('/') : 'Sin fecha');
const tono = n => (n >= 8 ? 'alta' : n >= 6 ? 'media' : n > 0 ? 'baja' : 'nula');

let datos = {};
let juegos = [];
let visibles = [];
let guardando = false;

/* ---------- Carátulas ---------- */

const alVer = 'IntersectionObserver' in window
  ? new IntersectionObserver(entradas => {
    for (const x of entradas) if (x.isIntersecting) { alVer.unobserve(x.target); pedir(x.target); }
  }, { rootMargin: '200px' })
  : null;
const juegoDe = new WeakMap();

function ponerImagen(marco, p) {
  const img = el('img', { alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
  img.addEventListener('error', () => img.remove());
  // Las apaisadas (cabeceras de Steam, sobre todo) se ven enteras en vez de recortadas.
  img.addEventListener('load', () => { if (img.naturalWidth > img.naturalHeight) img.classList.add('apaisada'); });
  img.src = p.u;
  marco.append(img);
}

async function pedir(marco) {
  const p = await resolver(juegoDe.get(marco));
  if (p && marco.isConnected) ponerImagen(marco, p);
}

/** El nombre queda debajo de la imagen: si falla o no existe, sigue habiendo carátula. */
function marcoPortada(g) {
  const marco = el('span', { clase: 'portada', 'aria-hidden': 'true' }, el('span', { clase: 'portada-texto' }, g.n));
  const p = portada(g);
  if (p) ponerImagen(marco, p);
  else if (p === undefined) {
    juegoDe.set(marco, g);
    if (alVer) alVer.observe(marco); else pedir(marco);
  }
  return marco;
}

/* ---------- Vistas ---------- */

const etiquetaMedalla = g => g.medalla && el('span', { clase: 'medalla ' + g.medalla }, MEDALLAS[g.medalla]);

function tarjeta(g) {
  return el('li', {}, el('button', { type: 'button', clase: 'tarjeta', 'data-id': g.id },
    marcoPortada(g),
    el('span', { clase: 'tarjeta-datos' },
      el('span', { clase: 'puesto ' + g.medalla }, g.puesto ? g.puesto + '.º' : 'Sin nota'),
      g.media > 0 && el('span', { clase: 'nota ' + tono(g.media) }, fmt(g.media))),
    el('span', { clase: 'tarjeta-nombre' }, g.n),
    el('span', { clase: 'tarjeta-notas' }, ...PERSONAS.map(p => el('span', {}, p.nombre + ' ', el('b', {}, fmt(g[p.nota])))))));
}

function fila(g) {
  return el('tr', {},
    el('td', { clase: 'num' }, g.puesto || '–'),
    el('td', { clase: 'celda-juego' }, el('button', { type: 'button', clase: 'enlace-juego', 'data-id': g.id }, marcoPortada(g), el('span', {}, g.n)), etiquetaMedalla(g) || ''),
    ...PERSONAS.map(p => el('td', { clase: 'num' }, fmt(g[p.nota]))),
    el('td', { clase: 'num' }, el('span', { clase: 'nota ' + tono(g.media) }, fmt(g.media))),
    ...PERSONAS.map(p => el('td', { clase: 'num pasado' + (Number(g[p.pasado]) > 0 ? ' si' : '') }, String(Number(g[p.pasado]) || 0))),
    el('td', { clase: 'num' }, anio(g) || '–'));
}

function tabla(lista) {
  const th = (t, props = {}) => el('th', { scope: 'col', ...props }, t);
  return el('div', { clase: 'tabla-marco', tabindex: '0', role: 'region', 'aria-label': 'Tabla de juegos' }, el('table', {},
    el('thead', {},
      el('tr', {}, th('#', { rowspan: 2 }), th('Juego', { rowspan: 2, clase: 'izq' }), th('Notas', { colspan: 3, scope: 'colgroup' }), th('Media', { rowspan: 2 }), th('Veces pasado', { colspan: 3, scope: 'colgroup' }), th('Año', { rowspan: 2 })),
      el('tr', {}, ...PERSONAS.map(p => th(p.nombre)), ...PERSONAS.map(p => th(p.nombre)))),
    el('tbody', {}, ...lista.map(fila))));
}

function pintarPodio() {
  const tres = ordenar(juegos.filter(g => g.puesto), 'm').slice(0, 3);
  $('podio').hidden = !tres.length;
  $('podio').replaceChildren(...tres.map(g => el('button', { type: 'button', clase: 'podio-juego', 'data-id': g.id },
    el('span', { clase: 'podio-puesto' }, String(g.puesto)),
    marcoPortada(g),
    el('span', { clase: 'podio-datos' }, el('span', { clase: 'podio-nombre' }, g.n), el('span', { clase: 'podio-nota' }, fmt(g.media))))));
}

function pintarPersonas() {
  $('personas').hidden = !juegos.length;
  $('personas').replaceChildren(...PERSONAS.map(p => {
    const r = resumenPersona(juegos, p);
    return el('div', { clase: 'persona' }, el('h2', {}, p.nombre),
      el('dl', {}, ...[['Nota media', fmt(r.media)], ['Puntuados', r.puntuados], ['Pasados', r.pasados]]
        .map(([t, v]) => el('div', {}, el('dt', {}, t), el('dd', {}, String(v))))));
  }));
}

function pintarDecadas() {
  const s = $('decada'), antes = s.value;
  const ds = [...new Set(juegos.map(anio).filter(Boolean).map(a => a.slice(0, 3) + '0'))].sort().reverse();
  s.replaceChildren(el('option', { value: '' }, 'Todas'), ...ds.map(d => el('option', { value: d }, 'Años ' + d)));
  s.value = ds.includes(antes) ? antes : '';
}

function pintarLista() {
  visibles = ordenar(filtrar(juegos, { texto: $('q').value, filtro: $('filtro').value, decada: $('decada').value }), $('orden').value);
  $('estado').textContent = visibles.length === juegos.length ? juegos.length + ' juegos' : `${visibles.length} de ${juegos.length} juegos`;
  alVer?.disconnect();
  document.querySelectorAll('#podio .portada').forEach(m => { if (juegoDe.has(m) && !m.querySelector('img')) alVer?.observe(m); });
  if (!visibles.length) {
    $('contenido').replaceChildren(el('div', { clase: 'vacio' }, el('p', {}, 'Ningún juego coincide con estos filtros.'),
      el('button', { type: 'button', clase: 'boton', onclick: () => { $('filtros').reset(); aplicarVista(); pintarLista(); } }, 'Quitar filtros')));
    return;
  }
  const enTabla = document.querySelector('[name=vista]:checked').value === 'tabla';
  $('contenido').replaceChildren(enTabla ? tabla(visibles) : el('ul', { clase: 'rejilla' }, ...visibles.map(tarjeta)));
}

function pintarTodo() {
  juegos = clasificar(datos);
  const conNota = juegos.filter(g => g.puesto).length;
  $('resumen').textContent = `${juegos.length} juegos. ${conNota} con nota, ${juegos.length - conNota} por puntuar.`;
  pintarPodio(); pintarPersonas(); pintarDecadas(); pintarLista();
}

/* ---------- Ficha ---------- */

function abrirFicha(id) {
  const g = juegos.find(x => x.id === id);
  if (!g) return;
  const i = visibles.findIndex(x => x.id === id), p = portada(g);
  const ir = d => { const v = visibles[i + d]; if (v) abrirFicha(v.id); };
  $('ficha').replaceChildren(
    el('div', { clase: 'ficha-portada' }, marcoPortada(g)),
    el('div', { clase: 'ficha-cuerpo' },
      el('div', { clase: 'ficha-alto' }, el('span', { clase: 'puesto' }, g.puesto ? 'Puesto ' + g.puesto : 'Sin nota'), etiquetaMedalla(g)),
      el('h2', { id: 'ficha-titulo' }, g.n),
      g.media > 0 && el('p', { clase: 'ficha-media' }, el('b', { clase: 'nota ' + tono(g.media) }, fmt(g.media)), ' de media'),
      el('table', { clase: 'ficha-notas' },
        el('thead', {}, el('tr', {}, ...['Quién', 'Nota', 'Veces pasado'].map(t => el('th', { scope: 'col' }, t)))),
        el('tbody', {}, ...PERSONAS.map(q => el('tr', {}, el('th', { scope: 'row' }, q.nombre),
          el('td', {}, el('span', { clase: 'barra', style: `--v:${(Number(g[q.nota]) || 0) * 10}%` }), el('b', {}, fmt(g[q.nota]))),
          el('td', {}, String(Number(g[q.pasado]) || 0)))))),
      el('p', { clase: 'ficha-pie' }, 'Fecha: ' + fechaLarga(g.f),
        p?.t && el('br'), p?.t && el('a', { href: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(p.t.replace(/ /g, '_')), target: '_blank', rel: 'noopener' }, 'Ver en Wikipedia'),
        p?.s && el('br'), p?.s && el('a', { href: 'https://store.steampowered.com/app/' + p.s, target: '_blank', rel: 'noopener' }, 'Ver en Steam')),
      el('div', { clase: 'acciones' },
        i > 0 && el('button', { type: 'button', clase: 'boton', onclick: () => ir(-1) }, 'Anterior'),
        i >= 0 && i < visibles.length - 1 && el('button', { type: 'button', clase: 'boton', onclick: () => ir(1) }, 'Siguiente'),
        el('button', { type: 'button', clase: 'boton', onclick: () => { $('ficha').close(); editar(g.id); } }, 'Editar'),
        el('button', { type: 'button', clase: 'boton boton-tinta', autofocus: true, onclick: () => $('ficha').close() }, 'Cerrar'))));
  if (!$('ficha').open) $('ficha').showModal();
  history.replaceState(null, '', '#juego=' + encodeURIComponent(id));
}
$('ficha').addEventListener('close', () => history.replaceState(null, '', location.pathname + location.search));

function abrirDesdeEnlace() {
  const m = /^#juego=(.+)$/.exec(location.hash);
  if (m) try { abrirFicha(decodeURIComponent(m[1])); } catch { /* enlace mal formado */ }
}

/* ---------- Editor ---------- */

/**
 * Selector de carátula del editor. Busca al escribir el nombre y elige sola la que coincide;
 * si el juego ya tenía una, la respeta hasta que alguien pulse otra.
 */
function selectorPortada(g, campoNombre) {
  const actual = g.n ? portada({ ...g, id: g.id }) || null : null;
  let elegida = actual, tocada = false, turno = 0, temporizador, enCurso = Promise.resolve();
  const aviso = el('p', { clase: 'selector-aviso', role: 'status' });
  const caja = el('div', { clase: 'selector-opciones' });

  function pintar(opciones) {
    const lista = [actual, ...opciones].filter((o, i, l) => o && l.findIndex(x => x?.u === o.u) === i);
    const opcion = (o, contenido, etiqueta) => {
      const r = el('input', { type: 'radio', name: 'portada', 'aria-label': etiqueta });
      r.checked = (elegida?.u || '') === (o?.u || '');
      r.addEventListener('change', () => { elegida = o; tocada = true; });
      return el('label', { title: etiqueta }, r, contenido);
    };
    caja.replaceChildren(...lista.map(o => opcion(o, el('img', { src: o.u, alt: '', referrerpolicy: 'no-referrer' }), o.t || 'Carátula actual')),
      lista.length ? opcion(null, el('span', {}, 'Sin carátula'), 'Sin carátula') : '');
  }
  async function buscar(ficha) {
    const n = campoNombre.value.trim(), mio = ++turno;
    if (n.length < 2) { aviso.textContent = 'Escribe el nombre y se buscará sola.'; if (!actual) { elegida = null; pintar([]); } return; }
    aviso.textContent = 'Buscando…';
    let opciones = [], fallo = false;
    try { opciones = ficha ? await buscarOpciones(ficha.en, ficha.articulo) : await buscarOpciones(n); } catch { fallo = true; }
    if (mio !== turno) return;
    if (!tocada && (ficha || !actual)) elegida = opciones.find(o => o.segura) || actual;
    // Tras cambiar el nombre, lo elegido a mano puede no estar entre las opciones nuevas.
    pintar(elegida && elegida !== actual ? [elegida, ...opciones] : opciones);
    aviso.textContent = fallo ? 'No se pudo buscar. Puedes guardar igualmente.'
      : elegida ? (opciones.length > 1 ? 'Si no es la correcta, elige otra.' : '')
        : opciones.length ? 'Ninguna coincide del todo. Elige una si es la correcta.' : 'No hay carátula para este nombre.';
  }
  campoNombre.addEventListener('input', () => {
    clearTimeout(temporizador);
    enCurso = new Promise(res => { temporizador = setTimeout(() => buscar().then(res), 450); });
  });
  pintar([]);
  enCurso = buscar();
  return {
    /** El juego se ha elegido de la lista de sugerencias: se sabe exactamente cuál es. */
    usar(ficha) { clearTimeout(temporizador); tocada = false; enCurso = buscar(ficha); },
    nodo: el('fieldset', { clase: 'selector' }, el('legend', {}, 'Carátula'), caja, aviso),
    /** Campos que hay que guardar con el juego. Espera a la búsqueda, pero no más de cinco segundos. */
    async campos(nombre) {
      await Promise.race([enCurso, new Promise(res => { setTimeout(res, 5000); })]);
      if (elegida && (tocada || elegida !== actual || nombre !== g.n)) return { p: elegida.u, ...(elegida.t ? { w: elegida.t } : {}) };
      if (!elegida && tocada) return { p: '' };
      return typeof g.p === 'string' ? { p: g.p, ...(g.w ? { w: g.w } : {}) } : {};
    },
  };
}

/** Desplegable de nombres bajo el campo. Solo orienta: se puede escribir cualquier otro nombre. */
function campoConSugerencias(campo, id, alElegir) {
  const lista = el('ul', { id: 'sugerencias', role: 'listbox', 'aria-label': 'Juegos', hidden: true });
  const enLista = new Set(juegos.filter(g => g.id !== id).map(g => normalizar(g.n)));
  let items = [], activo = -1, espera, control;
  for (const [k, v] of Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': 'sugerencias' })) campo.setAttribute(k, v);

  const cerrar = () => { lista.hidden = true; activo = -1; campo.setAttribute('aria-expanded', 'false'); campo.removeAttribute('aria-activedescendant'); };
  const parar = () => { clearTimeout(espera); control?.abort(); cerrar(); };
  function marcar(i) {
    activo = i;
    [...lista.children].forEach((li, j) => li.setAttribute('aria-selected', String(j === i)));
    if (i < 0) { campo.removeAttribute('aria-activedescendant'); return; }
    campo.setAttribute('aria-activedescendant', 'sugerencia-' + i);
    lista.children[i].scrollIntoView({ block: 'nearest' });
  }
  function elegir(i) { const s = items[i]; parar(); campo.value = s.nombre; alElegir(s); }
  function pintar() {
    lista.replaceChildren(...items.map((s, i) => el('li', { id: 'sugerencia-' + i, role: 'option', 'aria-selected': 'false', onclick: () => elegir(i) },
      el('span', {}, s.nombre),
      el('small', {}, [s.anio, s.nombres.some(n => enLista.has(normalizar(n))) && 'ya está en la lista'].filter(Boolean).join(', ')))));
    lista.hidden = !items.length; activo = -1;
    campo.setAttribute('aria-expanded', String(items.length > 0));
    campo.removeAttribute('aria-activedescendant');
  }
  campo.addEventListener('input', () => {
    clearTimeout(espera); control?.abort();
    const mio = control = new AbortController();
    espera = setTimeout(async () => {
      try { items = await sugerir(campo.value, mio.signal); } catch { if (mio.signal.aborted) return; items = []; }
      if (!mio.signal.aborted && document.activeElement === campo) pintar();
    }, 220);
  });
  campo.addEventListener('keydown', e => {
    if (lista.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); marcar((activo + 1) % items.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); marcar(activo <= 0 ? items.length - 1 : activo - 1); }
    else if (e.key === 'Enter' && activo >= 0) { e.preventDefault(); elegir(activo); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); parar(); }
  });
  lista.addEventListener('mousedown', e => e.preventDefault()); // que el campo no pierda el foco al pulsar
  campo.addEventListener('blur', parar);
  return el('div', { clase: 'con-sugerencias' }, campo, lista);
}

function editar(id) {
  const g = id ? { ...datos[id], id } : {};
  const numero = (k, max, step, etiqueta, valor) => el('input', { type: 'number', name: k, min: 0, max, step, inputmode: step === 1 ? 'numeric' : 'decimal', placeholder: '–', 'aria-label': etiqueta, value: valor || undefined });
  const error = el('p', { clase: 'error', role: 'alert' });
  const enviar = el('button', { clase: 'boton boton-tinta' }, id ? 'Guardar cambios' : 'Añadir juego');
  const borrar = id && el('button', { type: 'button', clase: 'boton boton-peligro' }, 'Borrar');
  const nombre = el('input', { id: 'editor-nombre', name: 'n', required: true, autocomplete: 'off', placeholder: 'Ej.: Hollow Knight', value: g.n });
  const selector = selectorPortada(g, nombre);
  const conLista = campoConSugerencias(nombre, id, selector.usar);
  const form = el('form', {},
    el('h2', { id: 'editor-titulo' }, id ? 'Editar juego' : 'Añadir juego'),
    el('div', { clase: 'campo' }, el('label', { for: 'editor-nombre' }, 'Nombre del juego'), conLista),
    selector.nodo,
    el('div', { clase: 'editor-notas' }, el('span'), el('span', {}, 'Nota (0–10)'), el('span', {}, 'Veces pasado'),
      ...PERSONAS.flatMap(p => [el('b', {}, p.nombre), numero(p.nota, 10, 0.01, 'Nota de ' + p.nombre, g[p.nota]), numero(p.pasado, 99, 1, 'Veces pasado por ' + p.nombre, g[p.pasado])])),
    el('label', { clase: 'campo' }, el('span', {}, 'Fecha'), el('input', { type: 'date', name: 'f', value: g.f })),
    error,
    el('div', { clase: 'acciones' }, borrar, el('button', { type: 'button', clase: 'boton', onclick: () => $('editor').close() }, 'Cancelar'), enviar));

  const mandar = async juego => {
    error.textContent = '';
    enviar.disabled = true;
    const fallo = await persistir(id || 'n' + Date.now(), juego, juego ? juego.n : g.n);
    enviar.disabled = false;
    if (fallo === null) $('editor').close(); else error.textContent = fallo;
  };
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const c = form.elements, v = { n: c.n.value.trim() };
    if (!v.n) { error.textContent = 'Escribe el nombre del juego.'; return; }
    for (const p of PERSONAS) v[p.nota] = Number(c[p.nota].value) || 0;
    for (const p of PERSONAS) v[p.pasado] = Number(c[p.pasado].value) || 0;
    v.f = c.f.value;
    if (enviar.disabled) return;
    enviar.disabled = true;
    Object.assign(v, await selector.campos(v.n));
    if (form.isConnected && $('editor').open) mandar(v); else enviar.disabled = false;
  });
  let seguro = false;
  if (borrar) borrar.addEventListener('click', () => {
    if (seguro) mandar(null);
    else { seguro = true; borrar.textContent = '¿Seguro? Borrar'; }
  });
  $('editor').replaceChildren(form);
  $('editor').showModal();
}

function pedirToken() {
  return new Promise(res => {
    const d = $('acceso'), campo = $('token');
    campo.value = ''; d.returnValue = '';
    d.addEventListener('close', () => { const t = campo.value.trim(); campo.value = ''; res(d.returnValue === 'ok' ? t : ''); }, { once: true });
    d.showModal();
  });
}
$('token-no').addEventListener('click', () => $('acceso').close(''));

/** Devuelve null si se ha guardado, o el mensaje de error. */
async function persistir(id, juego, nombre) {
  if (guardando) return 'Ya se está guardando otro cambio.';
  const token = almacen.leer('token') || await pedirToken();
  if (!token) return 'Falta el token del grupo para guardar.';
  guardando = true;
  try {
    datos = await guardar(token, id, juego, nombre);
    almacen.guardar('token', token);
    pintarTodo();
    $('estado').textContent = juego ? `Guardado: ${nombre}` : `Borrado: ${nombre}`;
    return null;
  } catch (e) {
    if (e.estado === 401 || e.estado === 403) {
      almacen.borrar('token');
      return 'GitHub no acepta el token. Vuelve a guardar para escribirlo de nuevo.';
    }
    if (e.estado === 404) { almacen.borrar('token'); return 'Este token no tiene acceso a la lista.'; }
    return 'No se pudo guardar. Revisa la conexión e inténtalo otra vez.';
  } finally { guardando = false; }
}

/* ---------- Arranque ---------- */

function aplicarVista() {
  const v = almacen.leer('vista');
  const r = v && document.querySelector(`[name=vista][value="${v === 'tabla' ? 'tabla' : 'caratulas'}"]`);
  if (r) r.checked = true;
}
const oscuro = () => (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light')) === 'dark';
const rotularTema = () => { $('tema').textContent = oscuro() ? 'Tema claro' : 'Tema oscuro'; };

$('tema').addEventListener('click', () => {
  const t = oscuro() ? 'light' : 'dark';
  document.documentElement.dataset.theme = t; almacen.guardar('tema', t); rotularTema();
});
$('nuevo').addEventListener('click', () => editar(null));
$('filtros').addEventListener('submit', e => e.preventDefault());
let espera;
$('q').addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(pintarLista, 120); });
$('filtros').addEventListener('change', e => {
  if (e.target.name === 'vista') almacen.guardar('vista', e.target.value);
  if (e.target.id !== 'q') pintarLista();
});
document.addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) abrirFicha(b.dataset.id); });
$('ficha').addEventListener('click', e => { if (e.target === $('ficha')) $('ficha').close(); });
window.addEventListener('hashchange', abrirDesdeEnlace);

rotularTema();
aplicarVista();
try {
  [datos] = await Promise.all([cargar(), cargarPortadas()]);
  $('nuevo').disabled = false;
  pintarTodo();
  abrirDesdeEnlace();
} catch {
  $('resumen').textContent = 'No se pudo cargar la lista.';
  $('contenido').replaceChildren(el('div', { clase: 'vacio' }, el('p', {}, 'No se pudo cargar la lista. Revisa la conexión.'),
    el('button', { type: 'button', clase: 'boton', onclick: () => location.reload() }, 'Volver a intentarlo')));
}
