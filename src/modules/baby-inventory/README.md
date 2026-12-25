# Compras de bebé en ToolHub

La tarjeta se descubre desde `metadata.ts`. La página usa `ToolBaseLayout` y la pantalla común `ToolSecurityGate`. Página y API aplican la misma autorización; el desbloqueo por PIN usa el endpoint común y una cookie firmada que se invalida al cerrar sesión.

Un producto nuevo pide nombre y medida (unidades o volumen). Los productos existentes sin medida siguen usando unidades. Las cantidades de volumen se guardan en mililitros enteros y se comparan por litro; se pueden introducir ml o L con coma o punto decimal en la calculadora y en las ofertas. El stock, mínimo y compras de estos productos se gestionan en litros. No se puede cambiar la medida de un producto con existencias, mínimo o historial para evitar reinterpretar el pasado. Se crea con stock y mínimo a cero; toca el contador o el aviso para cambiarlos. Los productos antiguos mantienen sus datos y vínculos a ofertas. Eliminar un producto con historial lo quita del stock y conserva sus ofertas vinculadas; si no tiene historial, se elimina del catálogo. Las ofertas se guardan por fecha, producto, tienda, importe total y unidades totales. Registrar la compra suma las unidades recibidas al stock una sola vez. Deshacerla conserva la oferta y retira la cantidad confirmada, sin dejar el stock negativo. Una compra antigua sin cantidad requiere indicar el ajuste o introducir cero para solo desmarcarla. Se conserva el precio unitario de las ofertas anteriores con gastos o unidades adicionales. Eliminar una oferta retira el precio del historial sin cambiar el stock; deshacer una compra es una acción separada. Gráficas usa solo los precios guardados del producto seleccionado, muestra hasta 12 puntos y marca el mínimo de todo su historial.

En el proyecto existente de Vercel:

| Variable | Qué configurar |
| --- | --- |
| `BABY_INVENTORY_ALLOWED_USERS` | Correos autorizados, separados por comas. No reutilizar listas de otras herramientas sin confirmarlo. |
| `BABY_INVENTORY_PIN` | Secreto propio de la herramienta, aleatorio (16–64 caracteres). No guardar en GitHub. |
| `BABY_INVENTORY_DB_NAME` | Base aislada; valores diferentes para pruebas y producción. Utiliza el `MONGODB_URI` común, no una copia de la credencial. |
| `BABY_INVENTORY_PROTECTED_PREVIEW` | Solo en la rama Preview protegida por Vercel Authentication. Con `1`, admite la sesión del panel en esa rama. No usar con dominios excluidos de la protección. No tiene efecto en Production. |

El Preview de esta rama tiene sus variables propias. Al pasar a Production, configurar sus variables y confirmar qué datos, si los hay, se quieren conservar de la base de Preview. Para acceso como administrador en Production se necesita un `ADMIN_CODE` propio; el código de fábrica no da acceso a este inventario. No cambiar el PIN general para desplegar esta herramienta.
