# Xenon

[![Descargar Xenon para Windows](https://img.shields.io/badge/Descargar%20Xenon-Windows%20x64-7157C8?style=for-the-badge)](https://github.com/rafaeldb22/Xenon/releases/latest/download/Xenon.exe)

Aplicación de escritorio personal y local para organizar el día, el conocimiento y los proyectos. La versión 0.1.0 establece la navegación, la configuración, los temas y el almacenamiento de escritorio.

## Vista previa web

Requiere Node.js 24 y npm.

```powershell
npm ci
npm run dev
```

Abre http://127.0.0.1:1420. La vista web guarda las preferencias y los eventos en el navegador y es independiente de la base de datos de escritorio.

## Escritorio en Windows

Instala Rust estable con el destino MSVC, Microsoft C++ Build Tools, el SDK de Windows y WebView2. Después ejecuta:

```powershell
npm ci
npm run tauri -- dev
```

Para generar el ejecutable de Windows usa `npm run tauri -- build --no-bundle` y abre `src-tauri/target/release/xenon.exe`. Xenon se ejecuta como aplicación gráfica en Windows, también en compilaciones de depuración. La aplicación guarda sus preferencias y su agenda en `%LOCALAPPDATA%\app.xenon.personal\xenon.sqlite3`.

## Pruebas

```powershell
npm run build
npx playwright install chromium
npm test
```

También se puede usar Edge instalado asignando `$env:XENON_BROWSER_CHANNEL = 'msedge'` antes de ejecutar Playwright.

## Oganesson TakeNotes

El intercambio local de agenda se abre desde Calendario. Consulta [el contrato JSON](docs/OGANESSON.md) para conectar la otra aplicación.

## Finanzas locales

Abre **Finanzas** para registrar movimientos, fijar un presupuesto mensual o por categoría y consultar el gasto acumulado. Los importes se guardan en céntimos de euro. Las devoluciones reducen el gasto neto y las transferencias propias quedan fuera del balance.

En **Importar extracto CSV** puedes asociar columnas y revisar los movimientos antes de confirmarlos. Se admiten archivos UTF-8 o Windows-1252 de hasta 2 MiB y 2.000 movimientos, encabezados, delimitadores de coma, punto y coma o tabulación, fechas ISO o día/mes/año e importes con coma decimal. Sin columna de tipo, los importes negativos se interpretan como gastos y los positivos como ingresos. Para distinguir devoluciones y transferencias utiliza una columna de tipo.

La deduplicación usa el identificador de tu extracto y su cuenta, o los campos visibles cuando falta el identificador. Los movimientos ya introducidos manualmente se revisan aparte. Deshacer el último lote retira sus movimientos sin editar y conserva los que modificaste. La exportación CSV contiene los movimientos del mes seleccionado.

En **Reglas de categorización** puedes asociar parte del concepto a una categoría. Si coinciden varias reglas, Xenon usa la más específica por longitud. Las categorías explícitas del archivo tienen prioridad y todas se pueden revisar antes de importar.

En **Gastos recurrentes** puedes programar cobros mensuales o anuales, pausarlos y registrar el pago cuando ocurra. El cierre estimado incorpora las cuotas previstas. Vincula un gasto manual o importado con su recurrente para que el mismo cobro cuente una sola vez. Las cuotas previstas no crean movimientos automáticamente.
