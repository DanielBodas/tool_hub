# Calendario familiar

Calendario independiente del permiso de nacimiento y de Compras de bebé. La vista semanal empieza en lunes; los días son fechas civiles de Madrid, no horas del servidor. Cada persona tiene versiones de su horario semanal con una fecha de inicio. El último horario que ya ha entrado en vigor rellena el día. Una excepción guardada para esa fecha tiene prioridad y se puede quitar para volver al horario habitual. «Ambos en oficina» no considera teletrabajo como disponibilidad para cuidar.

La ruta y la API verifican una sesión real de ToolHub y una lista explícita de cuentas. En Preview protegido por Vercel se puede habilitar el acceso de prueba con el código de ToolHub. No habilitar esa opción en Production. Configurar una base de datos distinta para cada entorno. La revisión de MongoDB evita que una edición antigua sustituya el calendario actualizado por el otro dispositivo; ante conflicto, cerrar el editor y pulsar Actualizar.

Pruebas: `node --test src/modules/family-calendar/model.test.ts`. El flujo `tests/browser/family-calendar.smoke.mjs` espera una instancia local con código ficticio, bandera de Preview y una base de datos de prueba vacía. No ejecutarlo con datos reales.

En **Configuración → Tipos de día** se pueden crear tipos compartidos para ambos. Las fechas y horarios guardan el identificador, no el nombre: renombrar conserva las asignaciones y archivar lo oculta al elegir sin perder los días ya anotados.

En la semana, toca la fecha en Agenda. La jornada de cada persona se muestra aparte de sus citas y actividades, que admiten varias horas y responsables independientes. Una recogida es un tipo de plan; solo cuenta como pendiente si se deja sin asignar. Las recogidas anteriores aparecen en la agenda y se conservan hasta que se editen o se borren. El editor guarda una única semana habitual. Los patrones alternos antiguos se siguen leyendo para respetar las fechas guardadas; guardar una nueva versión conserva las excepciones y se aplica desde la fecha elegida. Vacaciones y permisos pueden quedar por confirmar. Exportar un plan genera una copia .ics; no enlaza ni invita a otros calendarios.

El panel de avisos puede consultar únicamente los días de permiso del usuario que también tiene acceso al planificador, sin guardar una copia. En Preview solo consulta la base aislada de la rama. El aviso descargable del domingo está disponible si hay recogidas sin cubrir la semana siguiente; es una copia y no se cancela automáticamente.

Los avisos push son voluntarios por dispositivo, limitados a la rama protegida `dot/family-calendar`. La tarea `family-calendar-review` está declarada para los domingos a las 19:00 en Madrid; Vercel crea los horarios Preview inactivos hasta habilitarlos en esa rama. Necesita `FAMILY_CALENDAR_PREVIEW_PUSH=1`, las dos claves VAPID y `CRON_SECRET` de esa rama exclusivamente. El dispositivo debe conceder permiso desde el calendario (en iPhone, desde un icono añadido a Inicio). Si no hay recogidas sin asignar la semana siguiente, no envía nada. No trasladar variables o activar la tarea en Production sin revisar accesos y entorno.

Semana y mes no se expanden con los planes. Toca un día para abrir su agenda, ordenada por hora, con los planes sin hora al final. Las vistas y editores largos usan páginas cuando falta espacio; con teclado abierto o zoom, el editor conserva el desplazamiento nativo de accesibilidad.


Los planes se pueden repetir por semana en el mismo día y hora de Madrid. La agenda materializa cada fecha al consultarla; no escribe copias futuras. Cambiar o quitar un día deja intacto el resto de la repetición. «Dejar de repetir después de este día» conserva lo anterior y el día seleccionado. El aviso de solape solo compara planes con horas y una persona asignada en común: misma hora de inicio, o cruce con un intervalo explícito si se indica la hora de fin. No presupone disponibilidad según oficina o teletrabajo. Exportar .ics copia solo el día seleccionado.
