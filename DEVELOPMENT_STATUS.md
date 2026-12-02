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

## Prioridades, identidad y conexión en directo

- Las 3 de hoy permite editar, completar y guardar tres prioridades por fecha de Madrid, muestra el progreso real y permite consultar días anteriores.
- Xenon usa una X plana y vectorial. El logo se dibuja al aparecer. Al crear un evento se anima solo la fila nueva. Ambas transiciones respetan la reducción de movimiento.
- Se revisó Oganesson TakeNotes en `d28e0a9`. Se implementó el cliente de Supabase Auth y un puente SQL para recibir eventos de agenda en modo lectura tras vincular una cuenta. El puente y el cliente están desactivados en el ejecutable normal a la espera de la validación externa. Consulta [la documentación de la conexión](docs/OGANESSON.md).
- Pasaron trece pruebas Playwright con Edge, incluida la vinculación y el aviso en directo con un servidor simulado. PostgreSQL local verificó el SQL con dos cuentas aisladas. La prueba nativa de WebView2 comprobó la migración de SQLite de v3 a v4, el emblema y la persistencia de prioridades tras reiniciar.

## Emblema curvo y hábitos diarios

- El emblema parte de la imagen de referencia del usuario y conserva la silueta curva y el aro. Se usa en la ventana, el favicon y los iconos de escritorio. En la interfaz aparece con un fundido breve si el sistema permite animaciones.
- Los hábitos diarios se crean y renombran desde Inicio y Hoy. Las casillas semanales permiten confirmar o corregir días anteriores a partir de la fecha de inicio. El mapa de 20 semanas, las rachas y el cumplimiento mensual se calculan a partir de los registros.
- La migración 0005 almacena hábitos y registros en SQLite. El adaptador de vista previa web mantiene sus propios datos. Pasaron 14 pruebas Playwright en Edge y una prueba nativa de WebView2 comprobó la carga del emblema, la migración de v4 a v5 y la persistencia de los hábitos tras reiniciar.

## Emblema geométrico y objetivos

- El emblema conserva la barra, el lazo y la cola de la referencia. La nueva versión utiliza curvas más geométricas, un aro fino y una gama casi monocroma de violeta. La interfaz y los iconos de escritorio utilizan el mismo emblema.
- Inicio permite crear y editar objetivos numéricos, acumulativos, porcentuales, binarios y de ahorro. Se registra cada cambio, se puede consultar el historial y los tipos compatibles admiten una marca de ritmo lineal.
- La migración 0006 crea las tablas de objetivos e historial. Los cálculos de ahorro se guardan en céntimos enteros y el adaptador web conserva sus propios datos. Pasaron 16 pruebas Playwright en Edge. WebView2 comprobó la carga del emblema, la migración de v5 a v6 y la persistencia exacta de dos aportaciones de ahorro tras reiniciar.

## Hitos y finanzas locales

- Los objetivos por hitos se crean con una lista de hasta 20 pasos. Marcar o reabrir un hito actualiza el progreso y añade una entrada al historial en la misma transacción.
- Finanzas tiene su propia sección y un resumen mensual en Inicio. Registra el concepto, la fecha, la categoría, la cuenta y las observaciones para gastos, ingresos, devoluciones y transferencias propias. Los presupuestos mensuales y por categoría avisan al superar el límite.
- El gráfico separa el gasto observado de la estimación de cierre. La proyección se muestra a partir del séptimo día del mes cuando hay gastos observados. Se puede consultar el gasto neto del mes anterior cuando existen registros.
- La importación CSV es local e incluye mapeo de columnas, vista previa, revisión de errores, deduplicación y reversión del último lote. Deshacer conserva los movimientos editados. La exportación descarga el mes y evita interpretar textos como fórmulas. Las reglas persistentes aplican la coincidencia más larga al concepto cuando el CSV carece de categoría, y la vista previa permite cambiar la sugerencia.
- Las migraciones 0007 a 0011 preservan los objetivos existentes y los movimientos previos. Pasaron 22 pruebas de Playwright en Edge. WebView2 comprobó la actualización desde v6 conservando los objetivos existentes, la persistencia de hitos y movimientos después de reiniciar, los lotes CSV y los límites y reglas de categoría. Consulta en README el formato y los límites del CSV.

## Icono, arranque gráfico y gastos recurrentes

- Xenon utiliza un símbolo propio sobre una base cuadrada redondeada. El SVG de la aplicación es el origen de los iconos nativos.
- El ejecutable de Windows usa el subsistema gráfico en release y debug. La compilación recomendada para abrir la app es `src-tauri/target/release/xenon.exe`.
- Finanzas permite programar cobros mensuales o anuales y pausarlos. La migración 0012 vincula un movimiento con la cuota correspondiente, conserva los movimientos anteriores e impide más de un vínculo por recurrente y mes. El gráfico incorpora las cuotas pendientes sin volver a estimar como gasto variable una cuota ya vinculada.
- Pasaron 23 pruebas Playwright en Edge. WebView2 comprobó la carga del logotipo, la migración de v11 a v12 y un cobro vinculado después de reiniciar. Se verificó el subsistema gráfico y se extrajo el icono de ambos ejecutables.

## Registro de salud

- La nueva sección Salud y la tarjeta Tu día en números registran sueño, pasos y agua por fecha de Madrid. Permiten definir objetivos opcionales y ajustar el agua por vasos de tamaño configurable.
- El historial visual cubre las últimas 14 noches hasta la fecha consultada. La media solo utiliza noches registradas y distingue registros de cero de valores ausentes.
- La migración 0013 añade el registro y las preferencias a SQLite. La vista web conserva su almacenamiento separado. Pasaron 24 pruebas Playwright en Edge. WebView2 comprobó la actualización v12 a v13 y la persistencia de sueño, pasos y agua tras reiniciar. Se regeneró el ejecutable release de Windows.
- El usuario eligió Prisma, un símbolo abstracto sin letras sobre un cuadrado de esquinas redondeadas. Se aplica al icono de la interfaz y a los ejecutables de Windows.

## Entrenamiento y ánimo

- Salud permite crear, editar y borrar sesiones por semana, marcar descanso o realización y registrar duración y ejercicios con series, repeticiones y peso. Inicio y Hoy muestran los registros del día y el total semanal.
- El ánimo diario admite cinco niveles, nota y contexto opcionales, medias semanales y mensuales y calendario visual de cinco semanas. El resumen de Inicio y Hoy muestra los niveles y las medias. El texto personal se consulta desde Salud.
- La migración 0014 añade ambos registros a SQLite. Pasaron 26 pruebas de Playwright en Edge. WebView2 comprobó la migración de v13 a v14, la conservación de los datos de Salud y la persistencia de los ejercicios y el ánimo tras reiniciar.

## Barra superior de Windows

- La barra fija de Xenon reúne el emblema Prisma, el buscador y el control del panel de IA. La zona libre permite mover la ventana y el doble clic alterna su tamaño. Los controles de ventana están limitados a la ventana principal de Windows.
- El nombre sigue el patrón de onda por letras de Oganesson. Se pausa al pulsarlo y queda estático con la preferencia del sistema de reducir movimiento.
- Pasaron 27 pruebas Playwright en Edge. WebView2 comprobó maximizar, restaurar, minimizar, cerrar, la acción del doble clic y abrir el buscador.

## Lectura y Libros del año

- Lectura permite registrar un libro, editar autor, fechas, notas y valoración y guardar sesiones con página y duración opcional. Se puede deshacer la última sesión para corregir un avance o la finalización.
- Inicio permite registrar el avance y actualiza la estantería al completar un libro. Lectura permite consultar años anteriores. El ritmo se calcula cuando existen sesiones en fechas distintas. Las páginas anuales corresponden a sesiones registradas.
- La migración 0015 añade libros, sesiones y meta anual a SQLite. Pasaron 28 pruebas Playwright en Edge. WebView2 comprobó la actualización v14 a v15 y la persistencia de la meta, la sesión y la estantería después de reiniciar.

## Vista de calendario y preparación de Oganesson

- El calendario de Xenon adopta la estructura de año, mes, semana y detalle del día de TakeNotes. Admite crear eventos locales pulsando una hora y ver en las cuadrículas los títulos y horarios que entrega el puente de Oganesson.
- En escritorio se puede preparar la vinculación con la cuenta de Oganesson. Las credenciales se envían a su proveedor de identidad y la sesión queda en memoria. El puente requiere despliegue en Supabase. Una comprobación anónima devolvió HTTP 404 para el RPC. El flujo se verificó con un servidor simulado y el SQL en PostgreSQL local.
- Las transiciones del calendario distinguen la dirección al navegar, animan la aparición de eventos y respetan la preferencia del sistema de reducir movimiento.
- Se retiró la funcionalidad de Lectura. Se mantiene la migración 0015 y se han conservado los datos de las bibliotecas existentes.
- La migración 0016 permite recordar el mapeo de un formato CSV con una huella del encabezado. Los movimientos se guardan tras confirmar la importación.
- Pasaron 30 pruebas Playwright. WebView2 comprobó la actualización v15 a v16, la conservación de los registros anteriores, la cuadrícula de calendario y la persistencia del formato CSV.

## 0.1.1 — Entrenamiento y actualizaciones

- El icono Prisma y el nombre animado abren Inicio con teclado o ratón. La onda permanece activa al navegar y respeta la reducción de movimiento.
- El importador copia las sesiones de un plan de Alpha Progression a las fechas elegidas. Guarda el origen en la migración 0017 y deduplica las importaciones iguales. Queda por verificar el mapeo con un archivo exportado de una cuenta real.
- Xenon consulta las versiones estables de GitHub y pide confirmación para descargar. La comprobación manual se encuentra en Configuración. El actualizador de Tauri requiere una compilación con clave pública y una versión publicada con instalador firmado y manifiesto según el [procedimiento de publicación](docs/UPDATES.md).
- Pasaron 33 pruebas Playwright en Edge. WebView2 comprobó la migración SQLite de v16 a v17, la navegación con el logo, el aviso de actualización al iniciar con una respuesta de GitHub simulada y la persistencia de las sesiones importadas y de la versión omitida.

## 0.1.2 — Diario

- Diario guarda una entrada por fecha de Madrid con título opcional, edición, borrado confirmado e historial paginado. Se abre desde Inicio, Hoy, la barra lateral y el buscador de secciones.
- Los borradores se conservan en memoria al cambiar de fecha o sección. SQLite guarda las entradas cuando se pulsa Guardar. Inicio y Hoy muestran el acceso al Diario.
- Pasaron 35 pruebas Playwright en Edge. WebView2 comprobó la migración de SQLite de v17 a v18, la conservación de prioridades existentes, la escritura, la reapertura tras reiniciar y el borrado.

## Siguiente tarea

Incorporar rutinas reutilizables al Panel de vida. Validar el puente cuando se disponga de un entorno Supabase de Oganesson autorizado y una cuenta real. Para automatizar gastos, comprobar la cobertura de un proveedor de información de cuentas autorizado cuando se conozca el banco.
