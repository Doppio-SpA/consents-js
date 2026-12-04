# Doppio Consents — librería JS

Consentimiento de cookies y solicitudes ARSOP para sitios web, bajo la Ley 21.719 de Chile.

> **En desarrollo.** Todavía no hay una versión publicada ni funcionalidades utilizables.

## Estructura

| Carpeta          | Contenido                                      |
| ---------------- | ---------------------------------------------- |
| `packages/core`  | `@doppio/consents`: núcleo (IIFE, ESM y tipos) |
| `examples/astro` | Sitio de prueba para desarrollo y tests e2e    |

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

Los cambios que se publican llevan un changeset (`npm run changeset`).

## Instalación en un sitio

- El núcleo se carga como script clásico, síncrono y primero en el `<head>`.
- El archivo se sirve desde el propio sitio, nunca desde un CDN externo.
- El nombre del archivo publicado lleva la versión (`consents-X.Y.Z.js`).

## Licencia

[MIT](LICENSE) © Doppio SpA
