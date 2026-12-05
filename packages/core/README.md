# @doppio-spa/consents

Consentimiento de cookies y solicitudes ARSOP para sitios web, bajo la Ley 21.719 de Chile. Funciona
con la plataforma Doppio Consents.

El archivo `dist/consents-X.Y.Z.js` se copia al propio sitio y se carga como script clásico, primero
en el `<head>`:

```html
<script src="/vendor/consents-X.Y.Z.js" data-site-key="pk_…"></script>
```

En Astro se usa el adaptador `@doppio-spa/consents/astro`.

Documentación: <https://github.com/Doppio-SpA/consents-js#readme>
