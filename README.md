# App-Libros

App web para el móvil: los libros que tengo, los que quiero, su edición (normal, especial o de bolsillo) y qué tomos faltan de cada saga. Quienes regalan pueden reservar un libro sin que lo vea la persona dueña.

## Dos enlaces por biblioteca

| Enlace | Puede | No puede |
| --- | --- | --- |
| De la persona dueña | Añadir, editar y borrar libros y sagas | Saber si algo está reservado: el servidor no le envía ese dato |
| De regalos | Ver los libros y los deseos, reservar un libro con nombre y nota, y apuntar fechas especiales | Cambiar los libros ni ver la lectura, el reto, las notas de lectura o los préstamos |

Quien tiene un enlace entra sin cuenta ni contraseña, así que trátalos como una llave. **No pases el enlace de regalos a la persona dueña.** Si se escapa, crea uno nuevo en **Mis bibliotecas**.

## Ponerla en marcha

1. Crea una cuenta en [Cloudflare](https://dash.cloudflare.com/sign-up).
2. En **Workers & Pages**, pulsa **Create application**, elige **GitHub** y selecciona `App-Libros`.
3. Deja el nombre `app-libros` y pulsa **Save and Deploy**. La base de datos se crea sola en el primer despliegue.
4. En el Worker, entra en **Settings → Variables and Secrets → Add**, elige el tipo **Secret**, ponle de nombre `ADMIN_KEY` y como valor una contraseña larga. Pulsa **Deploy**.
5. Abre `https://<tu dirección>.workers.dev/admin.html`, entra con esa contraseña y crea la biblioteca. Ese dispositivo recordará la sesión.

Desde **Mis bibliotecas** (`/admin.html`) se crean otras bibliotecas, se cambian nombres, se comparten o renuevan los enlaces y se eliminan bibliotecas. Las demás personas no ven esa pantalla. Si cambias `ADMIN_KEY`, los enlaces repartidos siguen funcionando, pero habrá que volver a entrar y a pegarlos en **Mis bibliotecas**.

### Búsqueda de libros

Sin configurar nada se usa Open Library. Para usar también Google Books, crea una clave de la [Books API](https://developers.google.com/books/docs/v1/using) y añádela como secreto `GOOGLE_BOOKS_KEY`.

Las sagas en español salen de `src/catalogo.json` (Wikidata, CC0; se rehace con `scripts/catalogo.py`) y de `src/extras.json`, donde se pueden añadir a mano las que falten.

### Portadas y títulos en español

Los libros guardados en otro idioma pasan al español (`src/portadas.js`): la app abierta pide revisar los suyos de dos en dos y, además, hay una revisión cada 5 minutos. Cambia la portada de Open Library por la de la edición en español, de Open Library o, si allí no está, de Google Books, y el título original de libros y sagas por el español. No toca las fotos subidas ni los ejemplares con ISBN extranjero. Lo anterior queda en `cover_checks` y `title_was`; un título solo se cambia una vez, así que se puede volver a poner a mano. `src/portadas-es.json` guarda las portadas ya buscadas de las sagas de `src/extras.json`.

### Sinopsis

La ficha de un libro enseña su sinopsis, también con el enlace de regalos (`src/sinopsis.js`). Se usa, por orden: la escrita en el libro, la de `src/sinopsis.json` (resúmenes propios, sin destripes, de las sagas más populares) y la de Open Library, primero en español y si no en inglés. Lo encontrado se guarda en la tabla `synopses`, sin tocar los libros.

### Próximos tomos

`public/lanzamientos.json` guarda los tomos con fecha ya anunciada en español: nombres de la saga, autor, tomo, título y día. La app propone en **Próximos** los de las sagas de cada biblioteca. Se escribe a mano, comprobando cada fecha en la editorial o en una librería.

### Mi año

El reto y el resumen de lectura solo los recibe el enlace de la persona dueña.

### Estilo según la época del año

La librería cambia sola con la fecha: invierno, Carnaval, primavera, Día del Libro, verano, otoño, Halloween y Navidad. Las fechas y los adornos están en `public/epoca.js`, los colores en `public/style.css` y los dibujos se generan con `python3 scripts/decorado.py`.

## Desarrollo

```sh
npm install
cp .dev.vars.example .dev.vars   # y rellena ADMIN_KEY
npm run dev
npm test
```

Al editar, la app manda solo los campos que cambian (`PATCH`), así dos móviles pueden usar la misma biblioteca a la vez.

`src/index.js` es la API, `src/search.js` la búsqueda y `public/` la web, sin paso de compilación. El lector de códigos de barras es [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) 3.1.9 (MIT), copiado en `public/vendor/zxing`.
