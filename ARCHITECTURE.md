# Arquitectura

## Aplicación

La capa visual utiliza React, TypeScript estricto y Vite. CSS con tokens controla los temas y la cuadrícula de 12 columnas. Inter y Fraunces se empaquetan localmente con Fontsource, con licencia OFL. Lucide proporciona los iconos.

Los módulos iniciales son la interfaz de la aplicación, el Panel de vida, el reloj de Madrid y el adaptador de preferencias. React mantiene el estado de interfaz de esta fase. Se evaluará un almacén global cuando exista estado compartido entre varios módulos de dominio.

## Persistencia

La aplicación nativa utiliza Tauri 2 y SQLite incorporado mediante rusqlite. Rust administra la conexión y serializa las escrituras. La migración 0001 crea la tabla de preferencias y la 0002 incorpora la agenda, y la 0003 guarda la procedencia de las importaciones, con versión de esquema en `PRAGMA user_version`. La transacción de migración toma un bloqueo inmediato y conserva los datos si algo falla. Versiones desconocidas producen un error de apertura.

El frontend elige el adaptador por entorno. Tauri utiliza comandos tipados de preferencias y agenda. Los eventos se guardan como instantes UTC en milisegundos. La interfaz convierte fechas de Europe/Madrid y consulta por solapamiento con el día local. Vite usa almacenamiento de navegador separado del escritorio.

## Límites

La agenda es el primer módulo con datos del Panel de vida. El intercambio manual de agenda utiliza archivos JSON tipados. La integración directa y la recurrencia quedan pendientes. El resto de tarjetas muestra estados vacíos. No hay integraciones, proveedores de IA, permisos de plugins ni sincronización en esta fase. La CSP de escritorio solo admite recursos locales y el canal interno de Tauri.
