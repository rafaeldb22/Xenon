# Estado de desarrollo

## 0.1.0 — Fundamentos

- Inicio y Hoy muestran los estados vacíos del Panel de vida. Calendario identifica el módulo pendiente, y Configuración permite editar el perfil y la apariencia.
- El asistente inicial se puede omitir. El tema, el nombre, la barra lateral y el panel contextual persisten localmente.
- La vista de escritorio aplica la migración inicial de SQLite. La vista web almacena únicamente preferencias en el navegador.
- Verificación del 2 de diciembre de 2026. Compilación TypeScript/Vite y compilación Tauri para Windows correctas. Siete pruebas de Playwright en Edge cubren la persistencia web, el asistente inicial, la búsqueda por teclado, los cinco temas y los cinco tamaños de ventana. Una prueba nativa de WebView2 con perfil aislado verificó el asistente inicial, la escritura en SQLite y la recuperación del nombre y el tema tras reiniciar.
- La compilación genera un ejecutable de desarrollo. El instalador, las copias de seguridad y el modo demostración quedan pendientes.

## 0.2 — Primer incremento del Panel de vida

- Agenda local disponible en Calendario, Inicio y Hoy. Permite crear, editar, cancelar y borrar eventos, y consultar otros días desde Calendario.
- Entrada y presentación en hora de Madrid. Los eventos que cruzan medianoche aparecen en ambos días. Se pide elegir otra hora si la introducida se repite o no existe por un cambio horario.
- Animaciones de navegación, diálogos, panel lateral y controles. Se respeta `prefers-reduced-motion`.
- Diez pruebas Playwright en Edge cubren la agenda, los cambios de hora, las animaciones y los flujos anteriores. Compilaciones TypeScript/Vite y Tauri para Windows correctas. La prueba nativa de WebView2 conservó nombre y tema al migrar una base SQLite v1 y verificó creación, persistencia tras reiniciar, edición y borrado en la base v2.

## Intercambio local y emblema

- Calendario permite exportar eventos seleccionados e importar paquetes JSON v1 tras revisar su contenido. La migración 0003 guarda procedencia y fecha de importación en SQLite.
- El nuevo emblema usa la imagen de referencia en la interfaz, el favicon y los iconos de escritorio.
- Pasaron once pruebas Playwright en Edge. La prueba nativa de WebView2 comprobó la carga del emblema, la migración de SQLite de v2 a v3, la importación, la procedencia, la deduplicación y la descarga de JSON.
- El [contrato JSON](docs/OGANESSON.md) está listo para implementar o comprobar la compatibilidad con Oganesson TakeNotes. El intercambio de apuntes y la conexión directa siguen pendientes.

## Siguiente tarea

Implementar Las 3 de hoy. Guardar hasta tres prioridades por fecha local de Madrid, permitir editarlas y completarlas desde Inicio y Hoy y consultar el historial. Calcular el progreso diario a partir de las prioridades introducidas.
