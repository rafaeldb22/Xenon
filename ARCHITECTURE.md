# Arquitectura

La importación de Alpha Progression analiza el CSV en local y guarda las sesiones confirmadas en una transacción. La migración 0017 añade el origen de la sesión a SQLite. Un identificador derivado de la fecha y del contenido evita duplicar una sesión al repetir la misma importación.

La comprobación de versiones consulta la API pública de GitHub sin credenciales. Rust limita las descargas a la versión que se ofrece en el repositorio oficial. El actualizador de Tauri verifica la firma y la versión del instalador antes de ejecutarlo.

## Aplicación

La capa visual utiliza React, TypeScript estricto y Vite. CSS con tokens controla los temas y la cuadrícula de 12 columnas. Inter y Fraunces se empaquetan localmente con Fontsource, con licencia OFL. Lucide proporciona los iconos.

Los módulos iniciales son la interfaz de la aplicación, el Panel de vida, el reloj de Madrid y el adaptador de preferencias. React mantiene el estado de interfaz de esta fase. Se evaluará un almacén global cuando exista estado compartido entre varios módulos de dominio.

## Persistencia

La migración 0018 añade una entrada de Diario por fecha local. El historial consulta solo fechas y títulos, y el texto se lee al abrir la entrada en Diario. El editor conserva borradores en memoria hasta que se guardan mediante una escritura local. La vista web guarda las entradas en el navegador.

La aplicación nativa utiliza Tauri 2 y SQLite incorporado mediante rusqlite. Rust administra la conexión y serializa las escrituras. La migración 0001 crea la tabla de preferencias y la 0002 incorpora la agenda, la 0003 guarda la procedencia de las importaciones la 0004 incorpora las prioridades diarias la 0005 añade los hábitos con un registro por hábito y fecha y la 0006 crea los objetivos y sus entradas, con versión de esquema en `PRAGMA user_version`. La transacción de migración toma un bloqueo inmediato y conserva los datos si algo falla. Versiones desconocidas producen un error de apertura.

El frontend elige el adaptador por entorno. Tauri utiliza comandos tipados de preferencias y agenda. Los eventos se guardan como instantes UTC en milisegundos. La interfaz convierte fechas de Europe/Madrid y consulta por solapamiento con el día local. Vite usa almacenamiento de navegador separado del escritorio.

## Límites

La agenda es el primer módulo con datos del Panel de vida. El intercambio manual de agenda utiliza archivos JSON tipados. La integración directa de Oganesson está condicionada a la activación del puente de agenda en Supabase. La recurrencia queda pendiente. Las 3 de hoy registra hasta tres prioridades locales por fecha de Madrid. Hábitos y constancia calcula rachas y cumplimiento en código local sobre registros por día de Madrid. Objetivos del año guarda cantidades como centésimas enteras y registra los cambios en orden de escritura. La comparación lineal es opcional y utiliza fechas locales de Madrid. La migración 0007 añade hitos por objetivo sin perder entradas anteriores. Finanzas usa migraciones para movimientos y presupuestos (0008), lotes CSV reversibles (0009), límites por categoría (0010) reglas persistentes (0011) y gastos recurrentes (0012). Un índice único garantiza un cobro vinculado por recurrente y mes. La previsión separa gasto variable, movimientos previstos y cuotas pendientes. Los importes se persisten en céntimos enteros. Salud guarda el registro por día de Madrid y las preferencias en la migración 0013. Los campos sin dato permanecen nulos. El ajuste de agua se aplica en una transacción y conserva las demás métricas. La migración 0014 añade sesiones de entrenamiento y ánimo diario. Los ejercicios se guardan como una lista validada por sesión y el peso se guarda en gramos enteros. Ánimo se guarda por día local. La migración histórica 0015 conserva los registros de Lectura aunque su módulo se haya retirado. La migración 0016 guarda asignaciones por huella del encabezado CSV. El calendario combina rangos locales y remotos sin copiar los eventos de Oganesson a SQLite. Las tarjetas pendientes muestran estados vacíos. El cliente de Oganesson solo conecta tras activación y autorización de cuenta. La CSP permite recursos locales, el canal interno de Tauri y el host de Supabase de TakeNotes. Las sesiones de Oganesson solo se conservan en memoria.
