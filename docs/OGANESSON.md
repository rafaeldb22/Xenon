# Intercambio local con Oganesson TakeNotes

En Xenon, abre **Calendario → Intercambio con Oganesson TakeNotes**. Selecciona una fecha para exportar eventos de ese día y marca los eventos que quieras compartir. Para importar, abre un paquete JSON, revisa la previsualización y confirma la selección.

Cada aplicación mantiene su propio almacenamiento. El intercambio v1 cubre eventos de agenda. La lectura y la escritura en Oganesson dependen de que implemente o documente una función compatible. No se han comprobado contra una instalación de TakeNotes.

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
