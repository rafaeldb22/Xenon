# Instrucciones de Xenon

- Xenon es una aplicación personal de escritorio, local-first, en español por defecto. Usa Europe/Madrid, es-ES y EUR al incorporar datos financieros.
- Continúa desde DEVELOPMENT_STATUS.md y el historial de Git. Lee la arquitectura y el roadmap antes de elegir una tarea.
- Haz un cambio funcional cada vez. Conserva los flujos existentes y aplica migraciones compatibles. Actualiza el estado, el roadmap y el changelog. Guarda versiones estables en commits locales descriptivos.
- Usa TypeScript estricto, React, Vite, tokens CSS y Tauri 2 con SQLite. Mantén datos de usuario y secretos fuera de Git.
- Valida en la interfaz y en Rust. Usa SQL parametrizado y transacciones para operaciones compuestas.
- Arranca con espacios vacíos. Los datos de prueba o demostración deben estar aislados. Prueba los flujos reales antes de marcarlos como implementados.
- Mantén Oganesson independiente y sin modificaciones. Cualquier futura importación requiere selección explícita y conserva la procedencia.
- Cualquier salida de datos exige consentimiento. No contrates servicios, uses credenciales ni introduzcas costes sin autorización.
- Ejecuta el build y las pruebas pertinentes. Registra las comprobaciones nativas y visuales que queden pendientes.
