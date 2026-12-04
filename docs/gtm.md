# Google Consent Mode v2 y Google Tag Manager

## Qué hace la librería

1. Al ejecutarse, y antes de cualquier otro script, llama a `gtag('consent', 'default', …)` con todas
   las señales en `denied` salvo `security_storage`, y `wait_for_update: 500`.
2. Cuando verifica la configuración, y cada vez que la persona decide, llama a
   `gtag('consent', 'update', …)` según el mapeo señal → categoría de la plataforma.

## Orden en el `<head>`

```html
<head>
  <script src="/vendor/consents-X.Y.Z.js" data-site-key="pk_…"></script>
  <!-- Recién después, el fragmento de GTM o gtag.js -->
</head>
```

No agregues otro `gtag('consent', 'default', …)` en el sitio ni en una plantilla de GTM: reemplazaría
al de la librería.

## Configuración en GTM

1. En **Administrar → Configuración del contenedor**, activa **Habilitar resumen de consentimiento**.
2. En **Etiquetas → Resumen de consentimiento**, revisa cada etiqueta.
3. Las etiquetas de Google (GA4, Google Ads) ya consultan las señales: no necesitan nada más.
4. En las demás (Meta, LinkedIn, HTML personalizado…), en **Configuración avanzada → Configuración
   de consentimiento**, elige **Requerir consentimiento adicional para que se active la etiqueta** y
   agrega la señal que corresponda: `analytics_storage` para analítica, `ad_storage` para marketing.
5. Si una etiqueta debe dispararse justo cuando la persona acepta, usa como activador el evento que
   GTM emite al actualizarse el consentimiento, o márcala fuera de GTM como script bloqueado.

Comprueba el resultado con la vista previa de GTM, pestaña **Consent**.

## ¿Bloquear GTM o usar Consent Mode?

Con Consent Mode, GTM se carga siempre y las etiquetas de Google pueden enviar señales sin cookies
mientras el consentimiento está denegado. Si el sitio no debe contactar a Google antes de aceptar,
marca el fragmento de GTM como script bloqueado:

```html
<script type="text/plain" data-consent="analytics">
  /* fragmento de GTM */
</script>
```
