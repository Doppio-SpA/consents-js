# Publicar una versión

```sh
make info                          # versión actual y cambios pendientes
make patch DESC="descripción"      # o minor, o major
```

El comando exige estar en `main`, sin cambios pendientes y al día con `origin`, y que el llavero de
producción tenga al menos una llave. Corre `npm run check` y `npm run test:e2e`, versiona con
Changesets, hace commit `vX.Y.Z - descripción`, crea el tag `X.Y.Z` y hace push de ambos.

Si hay changesets pendientes de un nivel mayor que el pedido, se detiene.

El tag dispara `.github/workflows/publish.yml`, que repite los controles y publica en npm con
trusted publishing y provenance.

## Primera publicación

La configuración de trusted publishing se hace desde los ajustes de un paquete que ya existe:

1. `make minor DESC="primera versión"`. El workflow fallará en el paso de publicación: es esperado.
2. Desde el tag, publica a mano (pide el segundo factor). Esta versión sale sin provenance.

   ```sh
   git switch --detach X.Y.Z
   npm ci
   npm publish -w @doppio-spa/consents
   git switch main
   ```

3. En npmjs.com, en **Settings → Trusted publishing → GitHub Actions** del paquete:
   - Organización: `Doppio-SpA`
   - Repositorio: `consents-js`
   - Workflow: `publish.yml`
   - Marca que permita **`npm publish`**; por defecto solo se permite _stage publish_.

   La configuración debe completar una publicación exitosa en los 2 días siguientes: créala poco
   antes de publicar la siguiente versión.

4. Recomendado: en **Publishing access**, exige segundo factor y no permitas tokens.
