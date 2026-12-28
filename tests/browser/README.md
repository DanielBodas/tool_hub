# Regresiones de navegador

## Suite automatizada de integración

Una sola instalación de Chromium (`npx playwright install chromium`) después de `npm ci`. Ejecuta `npm run check:final` para comprobar los unitarios, generar un build y pasar todas las regresiones aisladas con datos sintéticos:

- Cabecera, carga y transiciones: `npm run test:browser -- --scope shell`.
- Espacio 3D: `npm run test:browser -- --scope space-3d`.
- Comparador de ofertas: `npm run test:browser -- --scope job-offer-evaluator` (necesita el CSS de un build reciente).
- Sin `--scope`, ejecuta las tres. No requieren credenciales reales ni MongoDB.

En desarrollo, ejecutar una de estas regresiones es opcional según el cambio; no hace falta ejecutar las tres ni volver a compilar cada vez. Al integrar, se ejecutan las tres en GitHub Actions.

## E2E históricos pendientes de actualización

Los siguientes scripts de servidor completo se conservan, pero **no se cuentan como pruebas verdes** en la integración automática todavía: `baby-inventory.smoke.mjs`, `family-calendar.smoke.mjs`, `hub-entry.smoke.mjs`, `job-offers.smoke.mjs`, `job-offers-migration.mjs`, `pwa-shell.smoke.mjs` y `tool-opening.smoke.mjs`. Necesitan un servidor y un entorno desechable compatible con la autorización centralizada actual. Algunos usan el endpoint retirado `/api/auth/unlock`, PINs antiguos o escrituras sin el token de workspace. Antes de incorporarlos al gate, hay que migrar esos fixtures al acceso actual y verificar sus expectativas, sin reducir la seguridad. Los escenarios reales de integración y el PWA instalado en iPhone no quedan cubiertos únicamente por los tres fixtures aislados.

Las instrucciones históricas de abajo se mantienen como referencia para esa migración; no son una receta válida para conectarse a producción.

# Job offer evaluator checks

Use a **new disposable database**. The browser test creates, changes and deletes synthetic offers and configuration; it refuses to run with existing offers or a workspace revision. No production data is needed.

1. Install Chromium with `npx playwright install chromium`.
2. Run `npm run build`, then start the app on `127.0.0.1:4300` with `JOB_OFFER_EVALUATOR_DB_NAME` set to a unique test database, `JOB_OFFER_EVALUATOR_PIN` set to a test-only PIN, and local MongoDB (or the built-in local mock) and auth configured.
3. Set `JOB_OFFER_EVALUATOR_TEST_PIN` to that same test PIN and run `node tests/browser/job-offers.smoke.mjs`.

The smoke test checks loading failure, empty state, creating and editing an offer and a criterion, conflict between two tabs, restoring the local draft after a failed save, deletion, and keyboard interaction with group weights. Run model and scoring regressions with `node --test tests/*.test.mjs`.

For the iPhone profile using WebKit, install it with `npx playwright install webkit`, then prefix the test command with `JOB_OFFER_EVALUATOR_TEST_BROWSER=webkit`. Use a fresh test database for each run.

The browser flow also checks that changing the decision rules is a normal saved action, that an unspecified hybrid schedule does not become two days by default, and that editing the optional fictional example never writes to the saved workspace. The final model uses a separate database document: GET can use the original workspace to seed compatible facts, while the first explicit save creates the new document without overwriting the original. `job-offers-migration.mjs` checks this against a disposable local mock database. Run it with the same test PIN and a fresh `JOB_OFFER_EVALUATOR_DB_NAME=migration-qa-<digits>` in both the server and test environments.

## PWA shell

With the local server running at port 4300, install WebKit (`npx playwright install webkit`) and run `node tests/browser/pwa-shell.smoke.mjs`. It verifies one consistent header, no repeated document splash on internal navigation, and horizontal fit on the iPhone 14 WebKit profile. Native installed-PWA launch imagery and physical safe areas still need testing on an actual iPhone.
