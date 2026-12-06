# Doppio Consents — librería JS

Consentimiento de cookies y solicitudes ARSOP para sitios web, bajo la Ley 21.719 de Chile.

> **Versión inicial (0.x).** La API todavía puede cambiar entre versiones menores.

```sh
npm install @doppio-spa/consents
```

## Estructura

| Carpeta          | Contenido                                          |
| ---------------- | -------------------------------------------------- |
| `packages/core`  | `@doppio-spa/consents`: núcleo (IIFE, ESM y tipos) |
| `examples/astro` | Sitio de prueba para desarrollo y tests e2e        |

## Desarrollo

Requiere Node 22.18 o superior.

```sh
npm install
npx playwright install chromium   # solo la primera vez
npm run check                     # lint, tipos, tests, build y tamaño
npm run test:e2e                  # tests contra examples/astro
```

Para levantar el sitio de prueba:

```sh
npm run build
npm run dev -w example-astro
```

Los cambios que se publican llevan un changeset (`npm run changeset`). Para publicar una versión,
ver [docs/publicar.md](docs/publicar.md).

## Instalación en un sitio

El sitio necesita su configuración **publicada** en la plataforma. Sin ella la librería falla
cerrado: bloquea todo lo no esencial y no muestra el banner.

- El núcleo se carga como script clásico, síncrono y primero en el `<head>`.
- El archivo se sirve desde el propio sitio, nunca desde un CDN externo.
- El nombre del archivo publicado lleva la versión (`consents-X.Y.Z.js`).

### Astro

Funciona con Astro 4 o superior, en sitios estáticos.

```js
// astro.config.mjs
import consents from '@doppio-spa/consents/astro';

export default defineConfig({ integrations: [consents()] });
```

```astro
---
import DoppioConsents from '@doppio-spa/consents/astro/DoppioConsents.astro';
---

<head>
  <DoppioConsents siteKey="pk_…" />
  <!-- el resto del head, incluidos los scripts de terceros -->
</head>
```

- La integración publica `vendor/consents-X.Y.Z.js` en tu sitio, en desarrollo y en el build, sin
  escribir en `public/`.
- El componente tiene que ser **lo primero del `<head>`**: no puede bloquear lo que va antes.
- En el navegador, la API tipada se obtiene con
  `getConsents()` desde `@doppio-spa/consents/astro/client`. No importes `consents` desde el paquete:
  crearía una segunda instancia sin configuración.
- Con View Transitions (`<ClientRouter />` o `<ViewTransitions />`), el banner se conserva y los
  scripts marcados que ya corrieron no se repiten, salvo que tengan `data-astro-rerun`. Pon el
  componente en todas las páginas, normalmente en el layout.

### Configuración

```html
<script src="/vendor/consents-X.Y.Z.js" data-site-key="pk_…"></script>
```

La librería pide la configuración a `https://consents.doppio.cl/api/v1`; `data-api-url` permite
apuntar a otro entorno durante el desarrollo. Solo acepta respuestas con un `key_id` de su llavero
(`packages/core/src/keys.ts`) y cuyo dominio sea el del sitio. Si la API falla, usa la última
configuración válida; si no hay ninguna, falla cerrado. El estado se consulta con
`await window.DoppioConsents.ready`.

### Modo embebido

Para un sitio que obtiene y verifica la configuración por su cuenta, como el plugin de WordPress:

```html
<script type="application/json" id="doppio-consents-settings">
  { "config": { … }, "endpoints": { "consents": "https://…", "arsop": "https://…" } }
</script>
<script src="/…/consents-X.Y.Z.js" data-settings="doppio-consents-settings"></script>
```

En ESM: `consents.init({ embedded: { config, endpoints } })`.

- El JSON va **antes** del script. `config` es el payload ya verificado por el sitio, decodificado.
- La librería no pide la configuración, no verifica la firma ni el dominio y no guarda copia. Solo
  comprueba su forma. Reglas de bloqueo, Consent Mode y decisión guardada se aplican dentro de
  `init`, antes del siguiente script de la página.
- Con `config: null`, una configuración que no sirve o sin `endpoints.consents`, falla cerrado.
- Las URL de `endpoints` se usan tal cual, sin agregar rutas ni parámetros. El sitio responde como la
  plataforma: 201 al registrar; en ARSOP, 201 con `tracking_code` y `received_at`; los errores, como
  `{"error":{"code","message","fields"}}`.
- Si una solicitud ARSOP falla, se muestra `error.message` como texto.
- Al escribir el JSON, escapa `<` (en PHP, `JSON_HEX_TAG`) y conserva los objetos vacíos como `{}`.

### Verificación de la firma y navegadores

La firma Ed25519 se verifica con WebCrypto. Una firma inválida descarta la respuesta.

| Navegador            | Verifica la firma desde | Sin verificar, desde |
| -------------------- | ----------------------- | -------------------- |
| Chrome y Edge        | 137                     | 103                  |
| Firefox              | 129                     | 101                  |
| Safari (macOS e iOS) | 17                      | 16.4                 |

En un navegador sin Ed25519, la librería **acepta la configuración sin verificar la firma** si llega
por HTTPS desde la plataforma, y lo indica con `verified: false`. En ese caso la protección es la de
HTTPS. Una copia sin verificar nunca reemplaza a una verificada. La verificación fuerte de la firma
vive en el plugin de WordPress (PHP con sodium).

Versiones según los datos de compatibilidad de MDN. La última columna es el mínimo aproximado que
exigen otras funciones usadas; las pruebas automáticas solo corren en versiones actuales.

### Bloqueo de scripts

La forma principal y segura es marcar cada script de terceros:

```html
<script type="text/plain" data-consent="analytics" src="https://…"></script>
<script type="text/plain" data-consent="marketing">
  /* código */
</script>
```

Se activan en el orden del documento al conceder la categoría. Usa `data-type="module"` para los
módulos.

Como respaldo, la librería bloquea los scripts sin marcar cuyo `src` **contenga** alguno de los
patrones de la configuración. Límites:

- En la primera visita los patrones llegan con la configuración: no alcanza a bloquear lo que se
  inserte antes. En las siguientes se aplican de inmediato desde la copia guardada.
- Un script sin marcar escrito en el HTML puede descargarse aunque no se ejecute, y en algunos
  navegadores puede ejecutarse. Márcalo.
- Al activar un script bloqueado se conservan `onload` y `onerror`, pero no los agregados con
  `addEventListener`.

### Contenido incrustado

```html
<iframe
  data-consent="marketing"
  data-src="https://www.youtube-nocookie.com/embed/…"
  title="…"
></iframe>
```

Mientras la categoría no esté concedida, en su lugar se muestra un aviso con un botón para aceptarla.
Aceptar desde el aviso registra una decisión con lo ya concedido más esa categoría.

Usa siempre `data-src`: con `src`, el navegador puede contactar al tercero antes de que la librería
lo vacíe. Sin configuración válida, el iframe queda vacío y no hay botón. Los textos del aviso son
fijos, porque la plataforma todavía no los entrega.

### Consentimiento

```js
await DoppioConsents.ready;
DoppioConsents.get('analytics'); // false
DoppioConsents.on('change', (consent) => {});
DoppioConsents.save(['analytics']); // registra una decisión sin pasar por el banner
DoppioConsents.openPreferences();
```

La decisión se guarda 180 días en la cookie `doppio_consent` y deja de valer si cambia la versión de
la política o las categorías. Al retirar una categoría ya concedida se borran las cookies que la
configuración le asocia (por nombre exacto, hasta donde el navegador lo permite) y se recarga la
página.

### Banner y preferencias

El banner aparece cuando no hay una decisión vigente. El panel se puede reabrir con el botón flotante
(según la configuración), con `DoppioConsents.openPreferences()` o con cualquier elemento que tenga
el atributo `data-consents-open` o la clase `consents-open`:

```html
<a href="#" data-consents-open>Preferencias de cookies</a>
<a href="#" class="consents-open">Preferencias de cookies</a>
```

Ambas formas hacen lo mismo y también funcionan si el clic cae en un elemento hijo (un `<span>` o un
ícono dentro del enlace).

> **WordPress, Elementor, Gutenberg y menús:** estos editores permiten agregar clases CSS, pero no
> atributos `data-*`. Usa la clase `consents-open`: en **Apariencia > Menús** va en el campo _Clases
> CSS_ del elemento (actívalo en _Opciones de pantalla_), y en bloques de Gutenberg, en _Avanzado >
> Clase CSS adicional_.

Si la plataforma configura el botón como oculto, el sitio **debe** mostrar un enlace como ese.

- Las categorías opcionales nunca aparecen premarcadas: `default_enabled` se ignora.
- Si la política no tiene URL, el enlace del panel muestra su contenido dentro del mismo panel.
- Si el banner es una barra abajo, o una tarjeta que ocupa todo el ancho (móvil), se agrega al final del
  `body` un espacio de su altura mientras está visible, y desaparece al decidir. Una tarjeta flotante en
  escritorio y el banner centrado no agregan nada. El `padding-bottom` del `body` no se modifica.
- En las páginas con `<doppio-arsop-form>`, un banner configurado al centro se muestra abajo, y mientras
  no haya decisión se reserva espacio al final aunque sea una tarjeta, para no tapar el botón de enviar.
- Los estilos usan `adoptedStyleSheets`, así que no requieren `unsafe-inline` en `style-src`.

### Registro de consentimiento

Cada decisión se envía a `POST /api/v1/consents` con un identificador aleatorio (`anonymous_id`, en la
cookie propia `doppio_consent_id`, creada con la primera decisión), la versión de la política y las
categorías aceptadas. Nada más.

El envío no bloquea la página. Si falla, queda en una cola en localStorage (máximo 20) y se reintenta
en la siguiente carga o decisión; solo se descarta si la plataforma rechaza los datos. Como la API no
ofrece una clave de idempotencia, un reintento puede duplicar un registro cuya respuesta se perdió, y
un registro reintentado queda con la hora en que llega.

### Formulario ARSOP

```html
<doppio-arsop-form></doppio-arsop-form>
```

Si el envío queda sin respuesta (sin red o por tiempo agotado) y la configuración trae
`policy.privacy_contact_email`, el aviso agrega ese contacto. El campo es opcional.

Envía la solicitud a `POST /api/v1/arsop/requests` y muestra el código de seguimiento. Funciona aunque
la configuración no cargue, y **no guarda en el navegador** lo que la persona escribe: si el envío
falla, lo escrito sigue en pantalla, pero no se reintenta solo.

Se puede ajustar desde el sitio con `::part()`: `form`, `field`, `label`, `input`, `error`, `alert`,
`policy`, `button`, `success` y `code`.

```css
doppio-arsop-form::part(form) {
  padding: 0;
}
```

Los textos son fijos, porque la plataforma todavía no los entrega.

### Política de privacidad

```html
<doppio-policy></doppio-policy>
```

Muestra la versión vigente con su número y fecha: el contenido, o un enlace si la plataforma entrega
una URL. Hereda la tipografía y los colores del sitio, y se ajusta con `::part(meta)` y
`::part(policy)`.

El contenido se convierte desde Markdown con un conversor mínimo (títulos, párrafos, listas, tablas,
negrita, cursiva y enlaces `http`, `https`, `mailto` o `tel`). **No interpreta HTML**: se muestra como
texto, igual que cualquier otro formato.

Google Consent Mode v2 y Tag Manager: [docs/gtm.md](docs/gtm.md).

## Licencia

[MIT](LICENSE) © Doppio SpA
