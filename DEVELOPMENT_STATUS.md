# Estado de desarrollo

## 0.1.0 — Fundamentos

- Inicio y Hoy muestran los estados vacíos del Panel de vida. Calendario identifica el módulo pendiente, y Configuración permite editar el perfil y la apariencia.
- El asistente inicial se puede omitir. El tema, el nombre, la barra lateral y el panel contextual persisten localmente.
- La vista de escritorio aplica la migración inicial de SQLite. La vista web almacena únicamente preferencias en el navegador.
- Verificación del 2 de diciembre de 2026. Compilación TypeScript/Vite y compilación Tauri para Windows correctas. Siete pruebas de Playwright en Edge cubren la persistencia web, el asistente inicial, la búsqueda por teclado, los cinco temas y los cinco tamaños de ventana. Una prueba nativa de WebView2 con perfil aislado verificó el asistente inicial, la escritura en SQLite y la recuperación del nombre y el tema tras reiniciar.
- La compilación genera un ejecutable de desarrollo. El instalador, las copias de seguridad y el modo demostración quedan pendientes.

## Siguiente tarea

Implementar agenda local como primer módulo de la versión 0.2. Añadir una migración compatible y operaciones para crear, editar y eliminar eventos, con zona horaria explícita. Alimentar la tarjeta Agenda de hoy en Inicio y Hoy desde los registros reales. Probar alta, edición, borrado y persistencia sin recurrencia ni integraciones en el primer incremento.
