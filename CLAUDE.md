# Doppio Consents — librería JS (consents-js)

## Contexto
Doppio Consents es la herramienta de Doppio para gestionar el consentimiento de cookies y las solicitudes ARSOP de los sitios de sus clientes, bajo la Ley 21.719 de Chile. Tiene tres piezas:

1. **Plataforma Consents** (repo `Doppio-SpA/consents`, Laravel + Filament, en consents.doppio.cl): configuración del banner, políticas, firma de la configuración y API v1.
2. **Esta librería** (repo `Doppio-SpA/consents-js`): banner, bloqueo de scripts, Consent Mode v2, formulario ARSOP y adaptadores por framework.
3. **Plugin WordPress** (otro repo, más adelante): incluirá el build IIFE de esta librería dentro de su zip.

Primer sitio piloto: doppio.cl (Astro). En los sitios que no son WordPress, los registros de consentimiento y las solicitudes ARSOP se envían a la plataforma.

## Fuente de verdad del contrato con la API
El README de la plataforma (repo `Doppio-SpA/consents`) define los endpoints, la autenticación, los campos, los códigos de error y el formato de la firma. Ese repo es SOLO de lectura desde aquí.

- No inventes endpoints, campos ni formatos. Si la librería necesita algo que la plataforma no ofrece, detente y descríbelo como un cambio pendiente en la plataforma.
- La firma se verifica sobre los bytes exactos de `payload`, tal como llegan; la librería no lo vuelve a serializar. Mantén un test con un payload y una firma reales generados por la plataforma.

## Estructura del monorepo
```
consents-js/
  packages/
    core/     → @doppio-spa/consents (IIFE + ESM + tipos; subpath /astro)
    react/    → @doppio-spa/consents-react (más adelante, con subpath /next)
    vue/      → @doppio-spa/consents-vue (solo cuando un cliente lo necesite)
  examples/
    astro/    → sitio de prueba para desarrollo y tests e2e
```

## Stack y convenciones
- npm workspaces, TypeScript en modo strict, tsup para compilar
- Vitest con happy-dom para tests unitarios; Playwright para e2e contra examples/astro
- ESLint + Prettier
- Changesets para versionar y publicar en npm (paquetes públicos, con provenance)
- Código y nombres en inglés; textos visibles y documentación en español
- Sin dependencias en tiempo de ejecución: las firmas se verifican con WebCrypto. `@noble/ed25519` es solo dependencia de desarrollo, para firmar en los tests
- Presupuesto de tamaño: el IIFE del núcleo pesa menos de 15 KB gzip (se verifica en CI)
- Compatibilidad: navegadores con soporte vigente; sin polyfills pesados

## Cómo se instala en un sitio
- El núcleo se ejecuta como **script clásico, síncrono y primero en el `<head>`**, antes que cualquier script de terceros. Si se carga como módulo diferido, llega tarde y no puede bloquear nada.
- El archivo se sirve **desde el propio sitio**, nunca desde un CDN externo (jsDelivr, unpkg, etc.): cargarlo de un tercero expondría la IP del visitante antes de que dé su consentimiento.
- El nombre del archivo publicado lleva la versión, para que la caché del navegador no deje un sitio pegado a una versión antigua.
- Los adaptadores (Astro, React, Vue) NO dibujan el banner: el núcleo lo hace. Los adaptadores solo inyectan el script correctamente y exponen la API del núcleo en el idioma de cada framework.

## Funcionalidades del núcleo
1. **Configuración firmada**
   - Pide `GET /api/v1/config` con la site key pública y envía `X-Consents-Library-Version` (formato X.Y.Z).
   - Verifica la firma Ed25519 con WebCrypto y un llavero de llaves públicas incorporadas en la librería, elegidas según `key_id`. Debe aceptar varias llaves (rotación en dos pasos).
   - Guarda la última configuración válida en localStorage, marcada como verificada o no verificada. Una no verificada nunca reemplaza a una verificada.
   - Firma inválida o `key_id` desconocido: descarta la respuesta y usa la última válida. Si no hay ninguna, **falla cerrado**: bloquea todo lo no esencial y no muestra el banner. Lo mismo si la petición falla.
   - Navegador sin Ed25519 en WebCrypto: acepta la configuración recibida directamente por HTTPS desde la plataforma, sin verificar la firma, y no falla cerrado. El `key_id`, el formato y el dominio se exigen igual.
   - La verificación fuerte de la firma vive en el plugin de WordPress (PHP con sodium).
2. **Banner y preferencias**
   - Dibujado con DOM puro dentro de un Shadow DOM. Textos, categorías, posición y color salen de la configuración.
   - "Aceptar todo" y "Rechazar todo" con el mismo peso visual. Nada viene premarcado salvo las categorías obligatorias.
   - Accesible: navegable con teclado, foco atrapado en el modal de preferencias, roles y etiquetas ARIA, contraste suficiente.
   - **Reabrir preferencias** en cualquier momento: botón flotante opcional, `consents.openPreferences()` y cualquier elemento con `data-consents-open` o con la clase `consents-open` (esta última para WordPress, Elementor y menús, que no permiten atributos `data-*`).
   - Se vuelve a pedir consentimiento si cambia la versión de la política o las categorías.
3. **Registro de consentimiento**
   - anonymous_id (UUID) guardado en una cookie propia del sitio. Nada que identifique a la persona.
   - Envía cada decisión a `POST /api/v1/consents` con la versión de política. El HMAC lo calcula la plataforma.
4. **Bloqueo de scripts**
   - Forma principal: scripts marcados por el sitio como `type="text/plain" data-consent="<categoría>"`, que se activan al aceptar la categoría.
   - Respaldo: un MutationObserver bloquea scripts insertados dinámicamente que coincidan con los patrones de la configuración.
5. **Consent Mode v2 y Google Tag Manager**
   - Fija `gtag('consent', 'default', …)` en denegado ANTES de que cargue GTM o gtag, y lo actualiza al decidir según el mapeo de la configuración.
   - Documenta cómo configurar GTM para que sus etiquetas respeten el consentimiento.
6. **Bloqueo de contenido incrustado**
   - iframes marcados con `data-consent` (YouTube, Google Maps, Instagram, etc.) se reemplazan por un aviso con un botón para aceptar esa categoría.
7. **Formulario ARSOP**
   - Web component `<doppio-arsop-form>` que envía a `POST /api/v1/arsop/requests`, con honeypot, validación de RUT opcional, estados de carga y error, y que muestra el código de seguimiento al terminar.
8. **Política de privacidad**
   - Web component `<doppio-policy>` que muestra la versión vigente (o enlaza a su URL), según lo que entregue la plataforma.
9. **API pública**
   - En el navegador el global es `window.DoppioConsents` (lo exige la plataforma); en ESM se importa como `consents`.
   - `consents.get(category)`, `consents.getAll()`, `consents.openPreferences()`, `consents.on('change', fn)` y `consents.version`. Tipada en TypeScript.

## Fuera de alcance por ahora
Adaptador de Vue, paquete para Laravel/Blade, apps móviles, IAB TCF y regímenes de otros países (GDPR, etc.).

## Cómo trabajar en este repo
- Se avanza por ETAPAS. En cada conversación haz SOLO la etapa que se pide.
- Antes de escribir código, muestra un plan corto y espera confirmación.
- Cada etapa termina con: lint, tipos y tests en verde, presupuesto de tamaño cumplido, un changeset si cambia algo publicable, y un commit con mensaje en español del tipo "Etapa N: descripción".
- Al terminar la etapa, detente y entrega un resumen corto: qué se hizo, cómo probarlo y qué queda pendiente.
