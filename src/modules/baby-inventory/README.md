# Compras de bebé en ToolHub

La tarjeta se descubre desde `metadata.ts`. La página usa `ToolBaseLayout` y la pantalla común `ToolSecurityGate`. Página y API aplican la misma autorización; el desbloqueo por PIN usa el endpoint común y una cookie firmada que se invalida al cerrar sesión.

En el proyecto existente de Vercel:

| Variable | Qué configurar |
| --- | --- |
| `BABY_INVENTORY_ALLOWED_USERS` | Correos autorizados, separados por comas. No reutilizar listas de otras herramientas sin confirmarlo. |
| `BABY_INVENTORY_PIN` | Secreto propio de la herramienta, aleatorio (16–64 caracteres). No guardar en GitHub. |
| `BABY_INVENTORY_DB_NAME` | Base aislada; valores diferentes para pruebas y producción. Utiliza el `MONGODB_URI` común, no una copia de la credencial. |
| `BABY_INVENTORY_PROTECTED_PREVIEW` | Solo en la rama Preview protegida por Vercel Authentication. Con `1`, admite la sesión del panel en esa rama. No usar con dominios excluidos de la protección. No tiene efecto en Production. |

El Preview de esta rama tiene sus variables propias. Al pasar a Production, configurar sus variables y confirmar qué datos, si los hay, se quieren conservar de la base de Preview. Para acceso como administrador en Production se necesita un `ADMIN_CODE` propio; el código de fábrica no da acceso a este inventario. No cambiar el PIN general para desplegar esta herramienta.
