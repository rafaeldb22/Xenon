# Seguridad

Xenon almacena las preferencias localmente. SQLite guarda esta configuración sin cifrado propio y hereda los permisos del perfil del sistema operativo. La vista previa web usa el almacenamiento del navegador.

Solo se exponen comandos de lectura y escritura de preferencias. Rust valida la entrada y utiliza una sentencia parametrizada. No se habilitan permisos de plugins ni accesos a archivos elegidos por el frontend.

No se incluyen telemetría ni proveedores externos. Antes de añadir integraciones, documenta permisos, gestión de credenciales del sistema operativo, política de consentimiento y tratamiento de contenido externo como datos no confiables.
