# Vicenote

Los videojuegos de Jai, Jes y Jav: notas, veces que los ha terminado cada uno y un ranking común.

## Qué hace

- Muestra cada juego con su carátula, o todos en una tabla.
- Calcula la media, el puesto y la medalla: 10 oros, 10 platas, 10 bronces y los 10 últimos en descenso.
- Busca sin distinguir tildes ni apóstrofos. Filtra por medalla, década o juegos sin nota.
- Ordena por media, por la nota de cada persona o por mayor desacuerdo.
- Cada juego tiene su enlace (`#juego=ID`) para compartirlo.
- Sugiere juegos mientras se escribe el nombre, consultando Wikidata en directo. Se puede escribir cualquier otro.
- Al añadir un juego busca su carátula en Wikipedia y la guarda con él. Si no acierta, se elige otra ahí mismo.
- Añade, edita y borra juegos desde la web con el token del grupo.

## Cómo está organizado

| Archivo | Contenido |
| --- | --- |
| `juegos.json` | La lista. La web lo edita con un commit por cambio. |
| `data/portadas.json` | Carátula revisada de cada juego (solo el enlace). |
| `js/config.js` | Repositorio de datos y personas. |
| `js/ranking.js` | Medias, puestos, filtros y orden. |
| `js/datos.js` | Lectura y guardado con la API de GitHub. |
| `js/portadas.js` | Carátulas y búsqueda en Wikipedia de los juegos nuevos. |
| `js/catalogo.js` | Sugerencias de nombres desde Wikidata. |
| `js/app.js` | Interfaz. |

En `juegos.json`, `n` es el nombre, `a`/`b`/`c` las notas de Jai, Jes y Jav (0 = sin nota), `x`/`y`/`z` las veces que lo ha pasado cada uno y `f` la fecha. Los juegos con carátula elegida en el editor llevan además `p` (imagen; vacío = sin carátula) y `w` (artículo de Wikipedia).

## Uso en local

No hay dependencias ni compilación.

```sh
npm start         # http://localhost:8000
npm test          # Node 22 o posterior
npm run portadas  # vuelve a generar data/portadas.json
```

Si una carátula no es la correcta, cámbiala desde *Editar*. Para cambiar la lista revisada, escribe el título exacto del artículo de la Wikipedia inglesa en `scripts/titulos.json` y ejecuta `npm run portadas`.

## Guardar cambios

Hace falta un token de GitHub de acceso limitado (*fine-grained*), solo para este repositorio y con permiso *Contents: Read and write*. Se queda en el navegador de cada uno. Un fork de la web lee y guarda en la lista original, la que indica `js/config.js`.

## Carátulas

Se enlazan desde Wikipedia y Steam, y no se copian al repositorio. Los derechos son de sus editoras.
