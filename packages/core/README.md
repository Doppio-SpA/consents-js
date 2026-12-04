# @doppio/consents

Consentimiento de cookies y solicitudes ARSOP para sitios web, bajo la Ley 21.719 de Chile. Funciona
con la plataforma Doppio Consents.

El archivo `dist/consents-X.Y.Z.js` se copia al propio sitio y se carga como script clásico, primero
en el `<head>`:

```html
<script src="/vendor/consents-X.Y.Z.js" data-site-key="pk_…"></script>
```

Documentación: <https://github.com/Doppio-SpA/consents-js#readme>
