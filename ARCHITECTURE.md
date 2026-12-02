# Arquitectura

## Aplicación

La capa visual utiliza React, TypeScript estricto y Vite. CSS con tokens controla los temas y la cuadrícula de 12 columnas. Inter y Fraunces se empaquetan localmente con Fontsource, con licencia OFL. Lucide proporciona los iconos.

Los módulos iniciales son la interfaz de la aplicación, el Panel de vida, el reloj de Madrid y el adaptador de preferencias. React mantiene el estado de interfaz de esta fase. Se evaluará un almacén global cuando exista estado compartido entre varios módulos de dominio.

## Persistencia

La aplicación nativa utiliza Tauri 2 y SQLite incorporado mediante rusqlite. Rust administra la conexión y serializa las escrituras. La migración 0001 crea una fila de preferencias versionada mediante `PRAGMA user_version`. La transacción de migración toma un bloqueo inmediato y conserva los datos si algo falla. Versiones desconocidas producen un error de apertura.

El frontend elige el adaptador por entorno. Tauri utiliza dos comandos tipados. Vite permite probar la interfaz con almacenamiento de navegador, separado del escritorio.

## Límites

Las tarjetas muestran estados vacíos. Los módulos de dominio se incorporan a partir de la versión 0.2. No hay integraciones, proveedores de IA, permisos de plugins ni sincronización en esta fase. La CSP de escritorio solo admite recursos locales y el canal interno de Tauri.
