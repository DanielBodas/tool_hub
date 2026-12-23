# Espacio 3D

Biblioteca privada de proyectos y versiones GLB. No genera geometría a partir de fotos:
el usuario importa modelos creados por un agente u otra herramienta. Visor ortográfico con rasterizado Canvas 2D (sin WebGL), giro, zoom, planta, corte de arquitectura identificable por nombres, y descarga del archivo original. Admite GLB 2.0 autónomo, sin Draco/Meshopt, hasta 64 MB y 350.000 triángulos. La previsualización usa colores base de materiales, no texturas.

- El visor ocupa el espacio disponible bajo la cabecera común. Al entrar solo se consulta el catálogo de metadatos: ningún GLB se descarga hasta elegir un espacio y una versión. Vaciar el visor cancela la descarga.
- La subida usa fragmentos de 1 MiB y requiere finalización antes de aparecer en la biblioteca. El formulario permite crear un espacio o elegir uno existente; el servidor asigna la versión con un contador atómico ascendente por proyecto. Los números reservados (incluidos los eliminados o las subidas fallidas) no se reutilizan.
- Los modelos previos conservan las etiquetas originales; las etiquetas numéricas reconocibles se respetan y los demás números se asignan de forma determinista. Se persisten antes de mutar el proyecto, sin modificar los GLB. Consultar no escribe datos.
- Se emplean las colecciones `models`, `model_chunks` y `version_counters`, todas aisladas por el framework ToolHub mediante `toolDatabase`. Producción y Preview conservan sus propios ámbitos y se respetan los modos compartido e individual.
- La página y la API requieren autorización central y el token del espacio de trabajo; la inspección de otro usuario es solo lectura.
- Modelos y fotos no deben formar parte del repositorio público.
- Protocolo para agentes: solicitar acceso autorizado de ToolHub y subir un GLB mediante la interfaz o API autenticada. Nunca incrustar credenciales en el código.
