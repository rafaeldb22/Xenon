# Actualizaciones de Windows

Ejecuta `scripts/build-installer.ps1` con Rust, MSVC y las dependencias de npm instaladas. El script compila el instalador NSIS x64, lo firma y genera `latest.json`. Usa la clave privada de publicación mediante `TAURI_SIGNING_PRIVATE_KEY` o su copia local en `.toolchain/xenon-updater.key`. Conserva una copia privada para futuras publicaciones. El repositorio incluye la clave pública.

Publica el instalador, su archivo de firma y el manifiesto en la misma release estable con etiqueta v seguida de la versión. Xenon comprueba GitHub al arrancar y ofrece instalar la nueva versión tras confirmación. El actualizador verifica la firma y la versión antes de abrir el instalador.
