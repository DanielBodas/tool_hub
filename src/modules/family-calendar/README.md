# Calendario familiar

Calendario independiente del permiso de nacimiento y de Compras de bebé. La vista semanal empieza en lunes; los días son fechas civiles de Madrid, no horas del servidor. Cada persona tiene versiones de su horario semanal con una fecha de inicio. El último horario que ya ha entrado en vigor rellena el día. Una excepción guardada para esa fecha tiene prioridad y se puede quitar para volver al horario habitual. «Ambos en oficina» no considera teletrabajo como disponibilidad para cuidar.

La ruta y la API verifican una sesión real de ToolHub y una lista explícita de cuentas. En Preview protegido por Vercel se puede habilitar el acceso de prueba con el código de ToolHub. No habilitar esa opción en Production. Configurar una base de datos distinta para cada entorno. La revisión de MongoDB evita que una edición antigua sustituya el calendario actualizado por el otro dispositivo; ante conflicto, cerrar el editor y pulsar Actualizar.

Pruebas: `node --test src/modules/family-calendar/model.test.ts`. El flujo `tests/browser/family-calendar.smoke.mjs` espera una instancia local con código ficticio, bandera de Preview y una base de datos de prueba vacía. No ejecutarlo con datos reales.

En **Configuración → Tipos de día** se pueden crear tipos compartidos para ambos. Las fechas y horarios guardan el identificador, no el nombre: renombrar conserva las asignaciones y archivar lo oculta al elegir sin perder los días ya anotados.
