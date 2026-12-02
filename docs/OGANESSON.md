# Oganesson TakeNotes

## Intercambio local

En Xenon, abre **Calendario → Intercambio con Oganesson TakeNotes**. Selecciona una fecha para exportar eventos de ese día y marca los eventos que quieras compartir. Para importar, abre un paquete JSON, revisa la previsualización y confirma la selección.

Cada aplicación mantiene su propio almacenamiento. El intercambio JSON cubre eventos de agenda. No se ha comprobado que TakeNotes lea esos archivos.

## Contrato JSON v1

El archivo es UTF-8 y admite hasta 4 MiB y 250 eventos. Los campos del ejemplo son obligatorios. Usa cadenas vacías para categoría, ubicación y descripción si se omiten.

```json
{
  "format": "xenon-exchange",
  "version": 1,
  "kind": "agenda",
  "source": "oganesson-takenotes",
  "events": [{
    "id": "84ecefe6-77c7-41e7-a679-ff56d11015aa",
    "title": "Evento de ejemplo",
    "startMs": 1796198400000,
    "endMs": 1796202000000,
    "category": "",
    "color": "violet",
    "location": "",
    "description": "",
    "cancelled": false
  }]
}
```

- `source` identifica la aplicación que genera el paquete, con valor `xenon` u `oganesson-takenotes`. Es un dato declarado por el archivo. Xenon lo conserva junto con la fecha de importación en SQLite.
- Usa UUID estables, únicos dentro de cada archivo y conservados al intercambiar registros. Xenon ignora los UUID que ya existen y conserva la versión local. Las ediciones y los borrados no se propagan entre aplicaciones.
- Las fechas son milisegundos UTC desde Unix. `endMs` debe ser posterior a `startMs`. Xenon presenta los horarios en Europe/Madrid.
- Colores admitidos: `violet`, `green`, `blue` y `amber`.
- Longitudes máximas en unidades UTF-16: título 120, categoría 60, ubicación 200 y descripción 2000.
- Los textos se muestran como texto plano. La importación no ejecuta su contenido. Cada lote confirmado se guarda en una transacción.

La extensión del contrato para apuntes y otros módulos utilizará tipos de paquete propios cuando se defina su formato.

## Vinculación en directo

El diseño se ha contrastado con el repositorio de Oganesson TakeNotes en el commit `d28e0a9`. Oganesson usa Supabase Auth con correo y contraseña. Su canal actual de notas no proporciona un resumen de agenda separado. La migración de integración añade una consulta limitada y un canal privado que solo avisa de cambios. Xenon vuelve a consultar los títulos y horarios del día o del periodo visible al recibir ese aviso. La consulta admite hasta 43 días y permite llenar las vistas de mes y semana sin acceder al cuerpo de las notas.

1. Un administrador de Oganesson revisa y prueba [la migración](oganesson/calendar-v1.sql) en su proyecto Supabase de pruebas antes de aplicarla al proyecto real. El repositorio de Oganesson y su infraestructura real permanecen sin cambios en esta entrega.
2. Xenon de escritorio muestra la vinculación por defecto. El servidor debe tener el puente desplegado antes de poder sincronizar. El cliente se limita al host indicado en el código y en la CSP. Solo activa `VITE_OGANESSON_REALTIME=on` en la vista web de pruebas.
3. En Xenon, abre Configuración → Oganesson TakeNotes y vincula la cuenta existente. La contraseña se envía al proveedor de identidad de Oganesson. La sesión solo permanece en memoria. Al desvincular, Xenon retira la agenda remota y cierra su sesión local.

La agenda de Oganesson se muestra en Inicio, Hoy y Calendario en modo lectura. La consulta limita el acceso a eventos activos de la cuenta autenticada y excluye bóveda, notas ordinarias, archivados, cuerpos de notas y adjuntos. Los avisos del canal no contienen títulos ni horarios. El enlace no escribe cambios en Oganesson ni guarda los eventos remotos en SQLite.

Playwright cubre inicio de sesión, actualización y desvinculación con un servidor simulado. Las reglas SQL se probaron en PostgreSQL local con dos cuentas de prueba. Falta una validación con Supabase Realtime y una cuenta reales tras autorizar el despliegue.
