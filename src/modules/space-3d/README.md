# Espacio 3D

Biblioteca privada de proyectos y versiones GLB. No genera geometría a partir de fotos:
el usuario importa modelos creados por un agente u otra herramienta. Visor ortográfico con rasterizado Canvas 2D (sin WebGL), giro, zoom, planta, corte de arquitectura identificable por nombres, y descarga del archivo original. Admite GLB 2.0 autónomo, sin Draco/Meshopt, hasta 64 MB y 350.000 triángulos. La previsualización usa colores base de materiales, no texturas.

- Las versiones se guardan en MongoDB (base `SPACE_3D_DB_NAME`, por defecto `toolhub_space3d`), colecciones `models` y `model_chunks`. En Vercel Preview se usa un sufijo `_preview` para aislar datos.
- La subida usa fragmentos de 1 MiB y requiere finalización antes de aparecer en la biblioteca.
- API y página requieren una sesión ToolHub admin configurada, un usuario autorizado o cookie PIN firmada. No acepta cookies legacy con valor `true`.
- Modelos y fotos no deben formar parte del repositorio público.
- Protocolo para agentes: solicitar acceso autorizado de ToolHub y subir un GLB mediante la interfaz o API autenticada. Nunca incrustar credenciales en el código.
