# @doppio-spa/consents

## 0.3.2

### Patch Changes

- 3d1d72a: El banner, el panel de preferencias, el aviso de contenido bloqueado y el formulario ARSOP aplican la tipografía configurada en la plataforma (`appearance.font_family`), con una alternativa genérica. La librería no descarga la fuente: el sitio ya la carga. Sin familia o con un valor no válido, se mantiene la tipografía del sistema.

## 0.3.1

### Patch Changes

- 93a1f0c: El banner ya no agrega un espacio al final de la página cuando es una tarjeta flotante en escritorio. Con barra abajo (o tarjeta a todo el ancho en móvil) el espacio sigue la altura del banner y se ajusta al cambiar el tamaño de la pantalla.

## 0.3.0

### Minor Changes

- eca9221: Reabrir las preferencias también con la clase `consents-open`, además de `data-consents-open`, para WordPress, Elementor, Gutenberg y menús, que no permiten atributos `data-*`.

## 0.2.1

### Patch Changes

- eb64204: El contacto de privacidad se lee desde la raíz de la configuración (`privacy_contact_email`), con `policy.privacy_contact_email` como respaldo. El formulario ARSOP acepta 200 además de 201 como éxito (envío idempotente que ya existía) y muestra el código de seguimiento en ambos casos.

## 0.2.0

### Minor Changes

- 6958963: Modo embebido, para sitios que entregan la configuración ya verificada y reciben los envíos (plugin de WordPress): `init({ embedded })` y `data-settings` en el IIFE. Si una solicitud ARSOP queda sin respuesta, el aviso agrega el contacto de privacidad cuando la configuración lo trae.
- Modo embebido para WordPress

## 0.1.2

### Patch Changes

- UUID sin depender de contexto seguro
- 846000c: El identificador anónimo ya no depende de un contexto seguro: si `crypto.randomUUID()` no está disponible, el UUID v4 se genera con `crypto.getRandomValues()`.

## 0.1.1

### Patch Changes

- eeb0163: El paquete se publica como `@doppio-spa/consents`, en la organización de Doppio en npm.
- nombre del paquete en npm

## 0.1.0

> Esta versión no llegó a publicarse en npm: el paquete pasó a llamarse `@doppio-spa/consents`.

### Minor Changes

- 34c9683: Banner y panel de preferencias accesibles, botón para reabrirlos, `openPreferences()` y `data-consents-open`.
- b6cfcec: Adaptador de Astro (`@doppio-spa/consents/astro`), compatible con View Transitions. El banner se vuelve a insertar cuando una navegación reemplaza el `body`.
- 4a2e215: Decisión de consentimiento (`get`, `getAll`, `save`, `on`), bloqueo de scripts marcados y por patrones, y Google Consent Mode v2.
- e31819c: Registro de cada decisión en `POST /api/v1/consents`, con identificador anónimo y reintentos.
- e6cf557: La firma se verifica con WebCrypto, sin dependencias en tiempo de ejecución. En navegadores sin Ed25519 se acepta la configuración recibida por HTTPS y se marca como no verificada.
- c0670da: Carga de la configuración firmada: verificación Ed25519, copia de la última configuración válida y fallo cerrado. El global pasa a ser `window.DoppioConsents`.
- primera versión
- 3a3f18c: Bloqueo de contenido incrustado: los `<iframe data-consent>` muestran un aviso hasta que se acepta su categoría.
- a3bad71: Formulario de solicitudes ARSOP: `<doppio-arsop-form>`.
- 678d843: Política de privacidad: `<doppio-policy>` y lectura dentro del panel de preferencias. El banner inferior ya no tapa el final de la página.

### Patch Changes

- 4665619: Llave pública de producción en el llavero.
