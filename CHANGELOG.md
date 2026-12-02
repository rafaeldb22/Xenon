# Cambios de Xenon

## 0.1.2 — Diario

- Diario permite guardar una entrada por fecha de Madrid, con título opcional e historial paginado.
- Se puede abrir desde Inicio, Hoy, la barra lateral y el buscador de secciones. Los borradores se conservan al cambiar de sección durante la sesión. Inicio y Hoy muestran el acceso al Diario.

## 0.1.1 — Entrenamiento y actualizaciones

- El icono Prisma y el nombre animado abren Inicio. La onda sigue al pulsarlos y respeta la preferencia del sistema de reducir movimiento.
- Entrenamiento importa planes CSV de Alpha Progression, permite asignar cada sesión a un día y copiar entre 1 y 12 semanas. Conserva el origen de las sesiones y evita duplicados al repetir una importación.
- Xenon consulta nuevas versiones estables de GitHub al abrirse y pide confirmación antes de descargar. Configuración ofrece una comprobación manual. La instalación integrada está disponible para compilaciones con clave pública y versiones publicadas con instalador firmado.

## En desarrollo — Panel de vida

- Calendario con vistas de año, mes y semana, horas visuales y agenda del día. La consulta de Oganesson abarca el periodo visible tras vincular una cuenta y desplegar el puente.
- Transiciones al navegar por el calendario, aparición animada de eventos y respuesta visual de los controles.
- Los perfiles CSV guardan asignaciones de columnas por formato sin guardar el extracto.
- Lectura y Libros del año salen de la interfaz y del código activo. SQLite conserva las tablas que se usaban para esos registros.

- Lectura y Libros del año con seguimiento de páginas, sesiones, notas, valoraciones, meta anual y estantería en Inicio.

- Barra superior compacta con controles de ventana en Windows y una onda que recorre el nombre Xenon. La animación se puede pausar y respeta la reducción de movimiento.

- Entrenamiento con sesiones previstas y realizadas, descanso, edición semanal y ejercicios con series, repeticiones y peso.
- Ánimo diario de cinco niveles, con medias y calendario visual. La nota y el contexto se muestran en Salud.

- Prisma es el nuevo icono de Xenon en la interfaz y en Windows.

- Registro local de sueño, pasos y agua en Salud, Inicio y Hoy, con objetivos opcionales e historial de sueño de 14 noches.

- Nuevo icono de Xenon de base cuadrada con esquinas redondeadas en la app y Windows.
- Las compilaciones nativas se abren sin consola en Windows.
- Gastos recurrentes mensuales y anuales con pausa, vínculo al movimiento real y previsión sin duplicar cobros vinculados.

- Objetivos por hitos con casillas independientes, barra de avance e historial.
- Finanzas registra gastos, ingresos, devoluciones y transferencias propias con presupuestos por mes y categoría, gráfico acumulado y previsión identificada como estimación.
- Importación y exportación CSV en local. La importación permite asociar columnas, previsualizar, excluir filas, detectar duplicados y deshacer lotes. Las reglas persistentes proponen categorías cuya asignación se puede ajustar antes de importar.

- Monograma de Xenon revisado con curvas geométricas, aro fino y una gama de violeta más contenida.
- Objetivos numéricos, acumulativos, porcentuales, binarios y de ahorro con historial y comparación lineal opcional.

- El emblema recupera el monograma curvo y el aro de la referencia con una versión mate y simplificada.
- Hábitos diarios en Inicio y Hoy con registro semanal, historial visual de 20 semanas, rachas y cumplimiento mensual.

- Emblema vectorial plano con trazado de entrada y animación de alta aplicada solo al nuevo evento.
- Las 3 de hoy guarda prioridades, progreso e historial por fecha de Madrid.
- Cliente de cuenta y migración de agenda en directo para Oganesson, pendientes de activación en Supabase.
- Intercambio de agenda v1 mediante JSON con selección, revisión previa y prevención de duplicados.

- Agenda local con alta, edición, cancelación y borrado. Calendario permite navegar por fecha y las tarjetas de Inicio y Hoy muestran los eventos del día.
- Migración SQLite para eventos y manejo de fechas en Europe/Madrid.
- Animaciones breves de navegación, diálogos y paneles, con soporte de movimiento reducido.

## 0.1.0 — Fundamentos

- Navegación entre Inicio, Hoy, Calendario y Configuración mediante enlaces y la paleta Ctrl+K.
- Configuración inicial opcional para nombre y tema. Temas Dark, Light, Warm, Sistema y acento personalizado.
- Panel de vida adaptable con fecha y semana de Madrid, progreso anual calculado y tarjetas sin datos de muestra.
- Barra lateral plegable y panel contextual de IA que indica su estado.
- Persistencia local con SQLite en la aplicación Tauri y almacenamiento independiente para la vista web.

## 0.1.3 — Instalador de Windows

- Instalador NSIS con actualizaciones firmadas desde GitHub, cabecera renovada y entrada escalonada de tarjetas.
