# Publicar actualizaciones para Windows

Xenon busca la última versión estable del repositorio `rafaeldb22/Xenon`. Usa etiquetas `vMAJOR.MINOR.PATCH` y mantén la misma versión en `package.json`, `src-tauri/Cargo.toml` y `src-tauri/tauri.conf.json`.

Para una versión portátil, publica el ejecutable como `Xenon.exe`. El botón del README y el aviso en Xenon enlazan a ese archivo.

Para permitir la instalación desde Xenon, compila con `XENON_UPDATER_PUBLIC_KEY` y firma el instalador NSIS con la clave privada correspondiente. Configura `TAURI_SIGNING_PRIVATE_KEY` y, si procede, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` mediante el almacén de secretos del entorno de publicación. La firma de Tauri debe incluir la versión de la aplicación.

Activa el empaquetado con un archivo de configuración adicional que contenga `{"bundle":{"active":true,"createUpdaterArtifacts":true}}`. Compila con `npm run tauri -- build --bundles nsis --config ruta-al-archivo.json`. Mantén también un `Xenon.exe` portátil para el enlace de descarga.

Publica el instalador y su firma. Añade un archivo `latest.json` a la misma versión con el número de la versión publicada, la plataforma `windows-x86_64` y, dentro de ella, la URL del instalador en esa etiqueta y el contenido del archivo `.sig` como firma. Prueba la actualización desde la compilación anterior que contiene la misma clave pública. [Formato del manifiesto y firma de Tauri](https://v2.tauri.app/plugin/updater/).
