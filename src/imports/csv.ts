export function splitCsv(content: string, separator: string) {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  let closed = false
  const addField = () => { row.push(field.trim()); field = ''; closed = false }
  const addRow = () => { addField(); if (row.some(Boolean)) rows.push(row); row = [] }
  for (let i = 0; i < content.length; i++) {
    const char = content[i]
    if (quoted) {
      if (char === '"' && content[i + 1] === '"') { field += '"'; i++ }
      else if (char === '"') { quoted = false; closed = true }
      else field += char
    } else if (char === separator) {
      addField()
      if (row.length > 100) throw new Error('El CSV supera las 100 columnas.')
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && content[i + 1] === '\n') i++
      addRow()
      if (rows.length > 2001) throw new Error('El CSV supera los 2.000 filas.')
    } else if (!closed && char === '"' && !field.trim()) {
      field = ''
      quoted = true
    } else if (!closed || char === ' ') {
      field += char
    } else {
      throw new Error('El CSV contiene una celda entre comillas no válida.')
    }
  }
  if (quoted) throw new Error('El CSV contiene comillas sin cerrar.')
  addRow()
  if (rows.length > 2001) throw new Error('El CSV supera los 2.000 filas.')
  return rows
}

export async function readCsvText(file: File) {
  if (file.size > 2 * 1024 * 1024) throw new Error('El archivo supera el límite de 2 MB.')
  const bytes = await file.arrayBuffer()
  let content
  try { content = new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
  catch { content = new TextDecoder('windows-1252').decode(bytes) }

  return content
}
