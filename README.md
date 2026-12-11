# Mental Refresh

Pequeña extensión para Chrome y Firefox que sustituye la pestaña nueva por un
microejercicio técnico. El patrón siempre es el mismo: **piensa primero → revela
→ aprende**.

No hay servidor, cuentas ni telemetría. Todo el contenido viaja dentro de la
extensión y funciona sin conexión.

## Qué incluye

- **308 entradas** repartidas en 5 categorías y 34 subcategorías.
- Tres tipos de entrada:
  - `code`: fragmento de hasta 15 líneas con resaltado y explicación oculta.
  - `question`: reto breve con respuesta y explicación ocultas.
  - `fact`: dato técnico con explicación oculta.
- Categorías: `programming`, `networking`, `os`, `devops` y `security`.
- Contenido en **español e inglés**. El código nunca se traduce.
- Badge de categoría con color propio + badge de dificultad.
- Botones **Revelar**, **Copiar** y **Otra entrada**.
- Atajos: `R` nueva entrada, `E` revelar/ocultar, `C` copiar.
- Opciones con selector de idioma, tema claro/oscuro/sistema, filtros por tipo y
  dificultad, checkboxes jerárquicos por categoría/subcategoría, exportación e
  importación JSON.
- Selección equilibrada por subcategoría activa, no por volumen de entradas.
- Historial anti-repetición de las últimas 5 entradas de la sesión.
- Sin dependencias de red en ejecución. `highlight.js` va empaquetado.

## Estructura

```text
mental-refresh/
├── manifest.json                # Chrome / Edge, Manifest V3
├── manifest-firefox.json        # Firefox, Manifest V2
├── newtab.html
├── newtab.css                   # estilos de la pestaña y de opciones
├── newtab.js
├── options.html
├── options.js
├── _locales/
│   ├── en/messages.json
│   └── es/messages.json
├── data/
│   ├── index.json               # categorías, subcategorías y colores
│   ├── programming.json         # 120 entradas (10 por subcategoría)
│   ├── networking.json          # 60 entradas (10 por subcategoría)
│   ├── os.json                  # 48 entradas (8 por subcategoría)
│   ├── devops.json              # 56 entradas (8 por subcategoría)
│   └── security.json            # 24 entradas (8 por subcategoría)
├── lib/
│   ├── highlight.min.js         # highlight.js 11.9 + gramáticas extra
│   └── i18n-content.js          # i18n de contenido, filtros, selección y storage
├── icons/
│   ├── icon-48.png
│   └── icon-128.png
└── README.md
```

## Instalación

### Chrome o Edge (Manifest V3)

1. Abre `chrome://extensions` (o `edge://extensions`).
2. Activa **Modo de desarrollador**.
3. Pulsa **Cargar descomprimida** y elige la carpeta que contiene
   `manifest.json`.
4. Abre una pestaña nueva. Los cambios de código se aplican al recargar la
   extensión desde esa misma página.

No hace falta compilar ni instalar dependencias.

### Firefox (Manifest V2)

Firefox necesita que el manifiesto se llame `manifest.json`. El proyecto deja
el de Chrome en ese nombre, así que usa una copia:

```bash
cp -r mental-refresh mental-refresh-firefox
cd mental-refresh-firefox
mv manifest.json manifest-chrome.json
mv manifest-firefox.json manifest.json
```

Después:

1. Abre `about:debugging#/runtime/this-firefox`.
2. Pulsa **Cargar complemento temporal**.
3. Selecciona el `manifest.json` de la copia.
4. Abre una pestaña nueva.

Los complementos temporales desaparecen al cerrar Firefox. Para una instalación
permanente hay que firmar el paquete desde AMO o usar una build de desarrollo de
Firefox. El `gecko.id` ya está definido en ambos manifiestos,
`manifest.json` (MV3) y `manifest-firefox.json` (MV2), así que AMO acepta
cualquiera de los dos.

> El código de la extensión es el mismo para ambos manifiestos. Solo cambia la
> versión del manifiesto y la forma del CSP (`extension_pages` en MV3, cadena en
> MV2).

## Uso

- **R** o **Otra entrada**: nueva entrada sin recargar.
- **E** o el botón de revelar: muestra respuesta (en preguntas) y explicación.
- **C** o **Copiar**: copia el código si existe; si no, título y explicación.
- **Opciones**: botón de la cabecera. Los cambios se guardan solos en
  `storage.sync`.

En las preguntas el botón dice **Revelar respuesta**; en código y datos dice
**Revelar explicación**. La tecla `E` hace lo mismo en ambos casos.

## Cómo funcionan los datos

`data/index.json` guarda los metadatos:

```json
{
  "id": "networking",
  "nameKey": "cat_networking",
  "color": "#1971c2",
  "subcategories": [
    { "id": "subnetting", "nameKey": "sub_networking_subnetting", "color": "#0b7285" }
  ]
}
```

Cada archivo `data/<categoría>.json` es un array de entradas:

```json
{
  "id": "net-subnetting-01",
  "category": "networking",
  "subcategory": "subnetting",
  "type": "question",
  "difficulty": "basic",
  "tags": ["cidr", "hosts"],
  "code": null,
  "language": null,
  "translations": {
    "es": {
      "title": "Hosts utilizables en una /26",
      "prompt": "¿Cuántas direcciones IPv4 de host utilizables ofrece una /26?",
      "answer": "62. 64 direcciones totales menos red y broadcast.",
      "explanation": "2^(32-26)=64; utilizables = 64-2..."
    },
    "en": {
      "title": "Usable hosts in a /26",
      "prompt": "How many usable IPv4 host addresses does a /26 provide?",
      "answer": "62. 64 total addresses minus network and broadcast.",
      "explanation": "2^(32-26)=64; usable = 64-2..."
    }
  }
}
```

Reglas por tipo:

| Tipo | `code` | `language` | `prompt` | `answer` | Campos obligatorios en cada idioma |
|---|---|---|---|---|---|
| `code` | string ≤ 15 líneas | p. ej. `javascript` | `null` | `null` | `title`, `explanation` |
| `question` | `null` | `null` | string | string | `title`, `prompt`, `answer`, `explanation` |
| `fact` | `null` | `null` | string | `null` | `title`, `prompt`, `explanation` |

- `difficulty`: `basic`, `intermediate` o `advanced`.
- `tags`: array de strings en minúsculas.
- El **código nunca se traduce**; solo `title`, `prompt`, `answer` y
  `explanation`.
- Si falta la traducción del idioma pedido se usa `en`. Si falta una traducción
  `en` completa, la entrada se descarta y se avisa por consola.
- El contenido se pinta con `textContent`; solo el HTML generado por
  `highlight.js` se inserta como HTML.

## Añadir un idioma

Ahora mismo la extensión incluye `en` y `es`. Para añadir otro idioma:

1. Copia `_locales/en/messages.json` a `_locales/<código>/messages.json` y
   traduce **todas** las claves. No cambies los nombres de las claves.
2. Añade el código a `SUPPORTED` y a la lista de idiomas de `mergeSettings()`
   en `lib/i18n-content.js`; actualiza `normalizeLang()` si el idioma tiene
   variantes regionales.
3. Añade el selector manual en `options.html` y su clave `language_<código>` en
   los `messages.json`.
4. Añade `translations.<código>` a las entradas que quieras traducir. Las que no
   lo tengan caen a `en` automáticamente.
5. Si el idioma es RTL, revisa los estilos; el HTML ya usa `dir="ltr"` en bloques
   de código y `dir="auto"` en texto.

La interfaz usa `browser.i18n.getMessage()` y sigue el idioma del navegador.
El selector de opciones cambia el idioma del **contenido**; para cambiar la
interfaz hay que cambiar el idioma del navegador y recargar la extensión. Esta
separación es intencionada: la API nativa de i18n no permite cambiar de locale
en caliente.

## Añadir una categoría o subcategoría

1. Añade la categoría o subcategoría a `data/index.json` con un `id` estable,
   un `nameKey` y un color de badge.
2. Añade las claves `cat_<id>` / `sub_<categoria>_<subcategoria>` a
   `_locales/en/messages.json` y `_locales/es/messages.json`.
3. Crea `data/<categoria>.json` con un array de entradas. El loader descubre las
   categorías desde `index.json`, así que no hay que tocar `newtab.js`.
4. La página de opciones genera los checkboxes automáticamente. Las categorías y
   subcategorías nuevas quedan activas por defecto.
5. Mantén al menos 8-10 entradas por subcategoría y una mezcla de tipos. En
   programación, la mayoría deben ser `code`.

## Contribuir

1. Respeta el esquema y las reglas de nulos de la tabla anterior.
2. Verifica la precisión técnica y evita duplicados. Una explicación debe aportar
   el *porqué*, no repetir el enunciado.
3. Los snippets deben ser cortos (≤ 15 líneas), ejecutables o realistas, y no
   incluir secretos ni instrucciones destructivas.
4. Traduce `title`, `prompt`, `answer` y `explanation`; deja el código intacto.
5. No añadas dependencias de runtime, `eval`, scripts inline, recursos remotos ni
   permisos nuevos sin justificarlo.
6. Comprueba el JSON y la sintaxis antes de enviar:

```bash
node --check newtab.js
node --check options.js
node --check lib/i18n-content.js
node -e 'const fs=require("fs"); for (const f of fs.readdirSync("data")) JSON.parse(fs.readFileSync("data/"+f)); console.log("data OK")'
node --test tests/storage.test.js
```

7. Prueba en Chrome y, si tocas el manifiesto o el almacenamiento, también en
   Firefox. Abre una pestaña nueva, pulsa `R` varias veces, revela una respuesta,
   copia y revisa las opciones.

## Selección e historial

`pickNextEntry()` agrupa las entradas por pareja categoría/subcategoría y elige
un grupo con la misma probabilidad. Después elige una entrada del grupo, saltando
las últimas cinco del historial si es posible. Así una subcategoría con 8
entradas no queda tapada por otra con 30.

El historial vive en `storage.session` (últimas 5 entradas). Si el navegador no
expone esa área o falla, se usa `storage.local`. Los ajustes viven en
`storage.sync`.

## Privacidad y seguridad

- Solo se declara el permiso `storage`. No hay `host_permissions`.
- No se hace ninguna petición de red: los datos y `highlight.js` están
  empaquetados.
- CSP estricta, sin `eval`, sin `new Function`, sin scripts inline.
- No hay analytics, cuentas ni sincronización propia.
- La importación de configuración valida que sea un objeto JSON y mezcla solo
  claves conocidas; no ejecuta contenido del archivo.

## Créditos

El resaltado de sintaxis usa [highlight.js](https://highlightjs.org/) 11.9.0,
incluido localmente bajo licencia BSD-3-Clause. Se han añadido las gramáticas de
Dockerfile, HTTP, Nginx, PowerShell y DOS al núcleo empaquetado.
