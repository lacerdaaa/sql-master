export type Literal = string | number | boolean | null

export function literal(value: Literal): string {
  if (value === null) return 'NULL'
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL'
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE'
  return `'${value.replace(/'/g, "''")}'`
}

/** Builds multi-row INSERT statements in batches. */
export function insertRows(table: string, columns: string[], rows: Literal[][], batchSize = 500): string {
  const statements: string[] = []
  for (let i = 0; i < rows.length; i += batchSize) {
    const values = rows
      .slice(i, i + batchSize)
      .map((row) => `(${row.map(literal).join(', ')})`)
      .join(',\n  ')
    statements.push(`INSERT INTO ${table} (${columns.join(', ')}) VALUES\n  ${values};`)
  }
  return statements.join('\n')
}
