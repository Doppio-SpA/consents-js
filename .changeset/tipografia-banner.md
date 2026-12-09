---
'@doppio-spa/consents': patch
---

El banner, el panel de preferencias, el aviso de contenido bloqueado y el formulario ARSOP aplican la tipografía configurada en la plataforma (`appearance.font_family`), con una alternativa genérica. La librería no descarga la fuente: el sitio ya la carga. Sin familia o con un valor no válido, se mantiene la tipografía del sistema.
