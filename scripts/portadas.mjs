// Regenera data/portadas.json a partir de juegos.json: `npm run portadas`.
// scripts/titulos.json fija el artículo de Wikipedia cuando el nombre de la lista es
// ambiguo o está abreviado; con null, el juego se queda sin carátula a propósito.
const WIKI = 'https://en.wikipedia.org/w/api.php?origin=*&action=query&format=json&redirects=1&prop=pageimages|description&piprop=thumbnail&pithumbsize=500&pilicense=any&pilimit=50&titles=';
const ES_JUEGO = /game|shooter|compilation|expansion/i;

async function consultar(titulos) {
  const res = {};
  for (let i = 0; i < titulos.length; i += 50) {
    const lote = titulos.slice(i, i + 50);
    const r = await fetch(WIKI + encodeURIComponent(lote.join('|')));
    if (!r.ok) throw new Error('Wikipedia respondió ' + r.status);
    const { query: q } = await r.json();
    const salto = Object.fromEntries([...(q.normalized || []), ...(q.redirects || [])].map(x => [x.from, x.to]));
    const pagina = Object.fromEntries(Object.values(q.pages).map(p => [p.title, p]));
    for (const t of lote) {
      let k = t;
      for (let n = 0; salto[k] && n < 5; n++) k = salto[k];
      res[t] = pagina[k];
    }
  }
  return res;
}

export async function generar(datos, titulos) {
  const V = ' (video game)', candidatos = {};
  for (const [id, g] of Object.entries(datos)) {
    const n = g.n.trim().split('\n')[0].replace(/´/g, "'"), anio = (g.f || '').slice(0, 4);
    candidatos[id] = id in titulos ? [titulos[id]].filter(Boolean) : [...(anio ? [`${n} (${anio} video game)`] : []), n + V, n];
  }
  const paginas = await consultar([...new Set(Object.values(candidatos).flat())]);
  const portadas = {}, faltan = [];
  for (const [id, lista] of Object.entries(candidatos)) {
    const p = lista.map(t => paginas[t]).find(x => x?.thumbnail && ES_JUEGO.test(x.description || ''));
    if (p) portadas[id] = { n: datos[id].n, t: p.title, u: p.thumbnail.source };
    else { portadas[id] = { n: datos[id].n, u: null }; faltan.push(datos[id].n); }
  }
  return { portadas, faltan, paginas };
}

if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('portadas.mjs')) {
  const { readFile, writeFile } = await import('node:fs/promises');
  const leer = async f => JSON.parse(await readFile(new URL(f, import.meta.url), 'utf8'));
  const destino = new URL('../data/portadas.json', import.meta.url);
  const antes = await leer('../data/portadas.json').catch(() => ({}));
  const { portadas, faltan } = await generar(await leer('../juegos.json'), await leer('titulos.json'));
  // Las carátulas puestas a mano (sin artículo de Wikipedia) no se pierden.
  for (const [id, p] of Object.entries(antes)) if (portadas[id] && !portadas[id].u && p.u && p.n === portadas[id].n) portadas[id] = p;
  await writeFile(destino, JSON.stringify(portadas, null, 1) + '\n');
  console.log(`${Object.values(portadas).filter(p => p.u).length} carátulas. Sin artículo: ${faltan.join(', ')}`);
}
