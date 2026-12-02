# Seguridad

Xenon almacena las preferencias y la agenda localmente. SQLite guarda esos datos sin cifrado propio y hereda los permisos del perfil del sistema operativo. La vista previa web usa el almacenamiento del navegador.

Se exponen comandos de preferencias y de agenda local. Rust valida la entrada y utiliza consultas parametrizadas. No se habilitan permisos de plugins ni accesos a archivos elegidos por el frontend.

No se incluyen telemetría ni proveedores externos. Antes de añadir integraciones, documenta permisos, gestión de credenciales del sistema operativo, política de consentimiento y tratamiento de contenido externo como datos no confiables.
