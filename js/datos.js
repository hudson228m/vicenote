import { REPO } from './config.js';

const API = `https://api.github.com/repos/${REPO.propietario}/${REPO.nombre}/contents/${REPO.archivo}`;
const RAW = `https://raw.githubusercontent.com/${REPO.propietario}/${REPO.nombre}/${REPO.rama}/${REPO.archivo}`;
const cabeceras = t => ({ Authorization: 'Bearer ' + t, Accept: 'application/vnd.github+json' });

// localStorage puede lanzar en modo privado o con las cookies bloqueadas.
export const almacen = {
  leer(k) { try { return localStorage.getItem(k); } catch { return null; } },
  guardar(k, v) { try { localStorage.setItem(k, v); } catch { /* sin persistencia */ } },
  borrar(k) { try { localStorage.removeItem(k); } catch { /* sin persistencia */ } },
};

export class ErrorApi extends Error {
  constructor(estado) { super('GitHub respondió ' + estado); this.estado = estado; }
}

async function leerApi(token) {
  const r = await fetch(API, { headers: cabeceras(token), cache: 'no-store' });
  if (!r.ok) throw new ErrorApi(r.status);
  const j = await r.json();
  const bytes = Uint8Array.from(atob(j.content.replace(/\s/g, '')), c => c.charCodeAt(0));
  return { sha: j.sha, datos: JSON.parse(new TextDecoder().decode(bytes)) };
}

async function leerJson(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new ErrorApi(r.status);
  return r.json();
}

export async function cargar() {
  const token = almacen.leer('token');
  if (token) try { return (await leerApi(token)).datos; } catch { /* seguimos con la copia pública */ }
  // En la web original el archivo está al lado; en un fork, la copia local se queda vieja.
  const esOriginal = location.hostname === REPO.propietario + '.github.io';
  const fuentes = esOriginal ? [REPO.archivo, RAW] : [RAW, REPO.archivo];
  try { return await leerJson(fuentes[0]); } catch { return leerJson(fuentes[1]); }
}

function aBase64(texto) {
  let s = '';
  for (const b of new TextEncoder().encode(texto)) s += String.fromCharCode(b);
  return btoa(s);
}

/**
 * Guarda o borra (juego = null) una entrada y devuelve la lista completa.
 * Relee siempre antes de escribir; si otro guarda a la vez (409), lo reintenta.
 */
export async function guardar(token, id, juego, nombre) {
  for (let intento = 0; ; intento++) {
    const { sha, datos } = await leerApi(token);
    if (juego) datos[id] = juego; else delete datos[id];
    const r = await fetch(API, {
      method: 'PUT', headers: cabeceras(token),
      body: JSON.stringify({ message: (juego ? 'Guardar ' : 'Borrar ') + nombre, content: aBase64(JSON.stringify(datos, null, 1)), sha }),
    });
    if (r.ok) return datos;
    if (r.status !== 409 || intento > 1) throw new ErrorApi(r.status);
  }
}
