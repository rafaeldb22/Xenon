# Seguridad

Xenon almacena las preferencias y la agenda localmente. SQLite guarda esos datos sin cifrado propio y hereda los permisos del perfil del sistema operativo. La vista previa web usa el almacenamiento del navegador.

Se exponen comandos de preferencias y de agenda local. Rust valida la entrada y utiliza consultas parametrizadas. La barra personalizada de Windows puede escuchar eventos y controlar la ventana principal mediante una capacidad de Tauri específica. Esa capacidad no concede acceso a archivos.

No se incluye telemetría. El conector opcional de Oganesson está desactivado por defecto. Cuando se habilita y se autoriza una cuenta, solo se conecta al host Supabase de TakeNotes para autenticación, agenda de lectura y avisos sin contenido. Antes de añadir integraciones, documenta permisos, gestión de credenciales del sistema operativo, política de consentimiento y tratamiento de contenido externo como datos no confiables.
