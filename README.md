# Xenon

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

Para compilar un ejecutable de desarrollo, usa `npm run tauri -- build --debug --no-bundle`. La aplicación guarda sus preferencias y su agenda en `%LOCALAPPDATA%\app.xenon.personal\xenon.sqlite3`.

## Pruebas

```powershell
npm run build
npx playwright install chromium
npm test
```

También se puede usar Edge instalado asignando `$env:XENON_BROWSER_CHANNEL = 'msedge'` antes de ejecutar Playwright.

## Oganesson TakeNotes

El intercambio local de agenda se abre desde Calendario. Consulta [el contrato JSON](docs/OGANESSON.md) para conectar la otra aplicación.
