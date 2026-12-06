---
'@doppio-spa/consents': patch
---

El contacto de privacidad se lee desde la raíz de la configuración (`privacy_contact_email`), con `policy.privacy_contact_email` como respaldo. El formulario ARSOP acepta 200 además de 201 como éxito (envío idempotente que ya existía) y muestra el código de seguimiento en ambos casos.
