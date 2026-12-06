---
'@doppio-spa/consents': patch
---

El identificador anónimo ya no depende de un contexto seguro: si `crypto.randomUUID()` no está disponible, el UUID v4 se genera con `crypto.getRandomValues()`.
