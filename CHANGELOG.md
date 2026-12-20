# Cambios

## 0.8.0
- Almacenamiento local: en el login se elige entre "GitHub" o "Una carpeta de este equipo". En local, los datos se guardan dentro de `.inventario/` en la carpeta que elijas (requiere Chrome o Edge; Firefox y Safari no soportan esto todavía y la opción queda deshabilitada). La carpeta se recuerda entre sesiones si el navegador lo permite. Mismos usuarios, roles, bodegas y reglas que en modo GitHub: es el mismo software, solo cambia dónde vive el archivo.
- Respaldo completo (solo administrador): descarga un único archivo con absolutamente todo (usuarios, bodegas, productos, movimientos, de todos los repos o de la carpeta local). "Restaurar" sube ese archivo y sobrescribe los datos actuales, con una confirmación explícita antes de hacerlo.
- Rendimiento: escribir en el buscador ya no repinta el resumen (productos/unidades/valor/stock bajo) ni el selector de bodega en cada letra, solo la tabla filtrada, y con una pequeña espera (150 ms) para no repintar en cada tecla.

## 0.7.0
- Importar CSV: botón junto a "Exportar CSV". Lee por nombre de columna (tolera orden distinto), revierte el prefijo anti-formula del propio exportador, descarta filas sin SKU o nombre. Si algún SKU del archivo ya existe en la bodega activa, pregunta si se deben actualizar esos (nombre/categoría/mínimo/costo/precio; el stock nunca se toca al actualizar, solo por movimientos) o dejarlos intactos y solo agregar los nuevos. Si ningún SKU coincide, importa directo sin preguntar. Un producto nuevo sí usa el stock del archivo como stock inicial.
- Primeros cimientos de la vitrina pública (aún sin interfaz para usarlos): 4 campos opcionales por producto (descripción, tallas, colores, foto), combinación de stock entre bodegas por SKU, formato de catálogo público `.lt` (igual a Latrode) y el commit al repositorio público separado, con limpieza de fotos huérfanas. Probado a fondo (incluida inyección de datos en el formato .lt e integridad binaria exacta de fotos); falta aún el botón "Publicar vitrina", la pantalla de fotos y la página pública en sí.

## 0.6.0
- Menus propios (sin el `<select>` del navegador): bodega y rol de usuario ahora usan un menu con el mismo diseno de la app, con teclado completo (flechas, Enter, Escape) y clic afuera para cerrar.
- Edicion rapida en la tabla: con una celda seleccionada (SKU, Producto, Categoria, Minimo o Precio), las flechas mueven la seleccion, Enter edita y Enter de nuevo confirma, Escape cancela sin guardar. El Stock no es editable ahi (solo cambia por movimientos, como siempre).
- Escape ahora saca el foco de la busqueda o de cualquier campo/celda; con una ventana abierta sigue cerrandola como antes.
- Se quito el icono de la bodega en la cabecera.
- Al iniciar sesion, el formulario se oscurece un poco mientras se conecta a GitHub.
- Los `<input type=number>` ya no muestran las flechitas nativas del navegador.

## 0.5.1
- `package-lock.json` incluido en el repo e instrucción de usar `npm ci` (no `npm update`).
- `package.json` fuerza (`overrides`) versiones seguras de dos dependencias internas de `javascript-obfuscator` (zod, minimatch) que no tenian relacion con nuestro codigo. `npm audit` ahora da 0 vulnerabilidades sin tocar la version de `javascript-obfuscator`.
- Aviso en el README: no correr `npm audit fix --force` aqui, porque "arregla" retrocediendo `javascript-obfuscator` a una version de 2017 con vulnerabilidades criticas peores.

## 0.5.0
- Selector de bodega con icono y etiqueta, más claro.
- Diálogo de confirmación propio para borrar producto o quitar usuario (antes era el `confirm()` del navegador).
- Atajos de teclado: `/` buscar, `n` nuevo producto, `b` nueva bodega, `u` usuarios, `e` exportar CSV, `t` tema, `v` vista, `?` ver esta ayuda. No actúan mientras se escribe en un campo ni con una ventana abierta.
- Botón "?" en la cabecera y tecla `?` abren el menú con todos los atajos.

## 0.4.0
- Corrección importante: la lectura de archivos dejó de usar la API "Contents" de GitHub (que puede cachear una versión vieja justo después de escribir) y pasó a leer por árbol + blobs de Git, objetos inmutables sin ese problema. Antes esto podía hacer que, al agregar un producto nuevo, se perdiera alguno de los anteriores.
- Diseño: la tabla ocupa todo el ancho (sin bordes laterales desperdiciados), pie de página fijo abajo y más compacto, tipografía base un poco más grande, scroll visible y estilizado en listas/diálogos/tabla.
- Nuevo botón "Vista": tamaño de letra ajustable (A−/A+/Restablecer), guardado en el equipo; por defecto el tamaño actual.

## 0.3.0
- Commits atómicos (Git Data API): producto + movimiento en un solo commit.
- Cola local + control optimista con reintento y reaplicación de la operación.
- Bodega con repo hogar; movimientos de meses nuevos pasan al siguiente repo si el hogar se llena.
- README: sección de API de GitHub.

## 0.2.0
- Almacenamiento JSONL (una fila por línea), archivos mensuales de movimientos.
- Pool de repos de datos: sharima-db, sharima-db-1, ... (crece solo al llegar a ~800 MB).
- Multi-bodega, login con roles (admin/operador), token cifrado en el equipo (AES-GCM + PBKDF2).
- Build ofuscado (esbuild + javascript-obfuscator) y despliegue a sharima-deploy.
- Pie de página reducido.

## 0.1.0
- MVP: productos, movimientos, stock bajo, búsqueda, CSV, tema.
