# BarSplit

Crea una cuenta por salida, añade participantes y registra consumiciones. Cada consumo conserva su precio y permite cobrar la cantidad por persona o dividir el total entre los seleccionados. La carta rápida recuerda los precios usados dentro de esa cuenta.

Los pagos al establecimiento y las transferencias entre amigos son registros distintos. La liquidación propone transferencias cuando el total pagado al establecimiento coincide con el consumido. No inicia ni realiza Bizums; marcar un pago como hecho confirma un movimiento ya realizado. Los importes se calculan en céntimos enteros y los restos de división se asignan a los primeros participantes seleccionados. El algoritmo agrupa deudas y créditos para reducir transferencias sin garantizar un mínimo global matemático.

La persistencia utiliza el workspace de ToolHub y control de revisiones. Las cuentas se listan por última actualización (hasta 200). El módulo no necesita credenciales propias ni accede a una base de producción desde Preview.

## Validación local

- `node --test tests/bar-split.test.mjs src/lib/toolAccess.test.ts`
- `npm run build`
- Para el smoke test, ejecuta ToolHub en modo desarrollo local con un código de validación de al menos 24 caracteres y un secreto local ficticio. Con Chromium disponible: `TEST_ORIGIN=http://127.0.0.1:4307 BAR_SPLIT_TEST_CODE=... node tests/browser/bar-split.smoke.mjs`. No lo ejecutes contra producción.
