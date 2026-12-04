import type { CheckRules, QueryResult, SqlValue } from './types'

export interface Verdict {
  correct: boolean
  messages: string[]
  sampleExtra?: SqlValue[]
  sampleMissing?: SqlValue[]
}

const NUMERIC_TEXT = /^-?\d+(\.\d+)?$/

/** Turns a value into a comparable key, so 120, '120' and '120.00' are equal. */
export function normalizeValue(value: SqlValue): string {
  if (value === null) return '∅null'
  if (typeof value === 'boolean') return value ? 't' : 'f'
  if (typeof value === 'number') return value.toFixed(2)
  if (typeof value === 'string') return NUMERIC_TEXT.test(value) ? Number(value).toFixed(2) : value
  return JSON.stringify(value)
}

const rowKey = (row: string[]) => row.join('␟')

function normalizeRows(rows: SqlValue[][]): string[][] {
  return rows.map((row) => row.map(normalizeValue))
}

function columnFingerprint(rows: string[][], index: number): string {
  return rows
    .map((r) => r[index] ?? '')
    .sort()
    .join('␟')
}

/**
 * Finds, for each expected column, an actual column holding the same values.
 * Returns the actual column index per expected column, or null when impossible.
 */
function matchColumns(expected: string[][], actual: string[][], width: number): number[] | null {
  const free = new Set(Array.from({ length: width }, (_, i) => i))
  const mapping: number[] = []
  for (let e = 0; e < width; e++) {
    const target = columnFingerprint(expected, e)
    const found = [...free].find((a) => columnFingerprint(actual, a) === target)
    if (found === undefined) return null
    mapping.push(found)
    free.delete(found)
  }
  return mapping
}

function countKeys(rows: string[][]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const key = rowKey(row)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

/** Rows of `a` that are not matched by a row of `b` (multiset difference), as indexes of `a`. */
function unmatched(a: string[][], b: string[][]): number[] {
  const available = countKeys(b)
  const out: number[] = []
  a.forEach((row, i) => {
    const key = rowKey(row)
    const n = available.get(key) ?? 0
    if (n > 0) available.set(key, n - 1)
    else out.push(i)
  })
  return out
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function checkResult(expected: QueryResult, actual: QueryResult, rules: CheckRules): Verdict {
  const width = expected.columns.length

  if (actual.columns.length === 0) {
    return {
      correct: false,
      messages: ['Sua consulta não devolveu nenhuma coluna. A resposta precisa ser um SELECT.'],
    }
  }

  if (rules.columnNames) {
    const got = actual.columns.map((c) => c.name.toLowerCase())
    const want = rules.columnNames.map((n) => n.toLowerCase())
    if (got.join(',') !== want.join(',')) {
      return {
        correct: false,
        messages: [
          `As colunas precisam se chamar exatamente: ${rules.columnNames.join(', ')}. As suas se chamam: ${actual.columns
            .map((c) => c.name)
            .join(', ')}.`,
        ],
      }
    }
  }

  if (actual.columns.length !== width) {
    return {
      correct: false,
      messages: [
        `A resposta tem ${plural(width, 'coluna', 'colunas')} e a sua consulta devolveu ${actual.columns.length}. Confira o que vem logo depois do SELECT.`,
      ],
    }
  }

  const want = normalizeRows(expected.rows)
  let got = normalizeRows(actual.rows)
  let actualRows = actual.rows

  // Same data with the columns in another order still counts, unless names are enforced.
  if (!rules.columnNames && got.length === want.length) {
    const mapping = matchColumns(want, got, width)
    if (mapping && mapping.some((a, e) => a !== e)) {
      got = got.map((row) => mapping.map((a) => row[a]!))
      actualRows = actualRows.map((row) => mapping.map((a) => row[a]!))
    }
  }

  const missing = unmatched(want, got)
  const extra = unmatched(got, want)

  if (missing.length === 0 && extra.length === 0) {
    if (rules.orderMatters && got.some((row, i) => rowKey(row) !== rowKey(want[i]!))) {
      return {
        correct: false,
        messages: ['Os dados estão certos, mas a ordem das linhas não. Esta missão pede uma ordenação específica.'],
      }
    }
    return { correct: true, messages: [] }
  }

  const messages: string[] = []
  if (got.length !== want.length) {
    messages.push(
      `A resposta tem ${plural(want.length, 'linha', 'linhas')} e a sua consulta devolveu ${got.length}.`,
    )
  }
  if (missing.length > 0) {
    messages.push(`${missing.length === 1 ? 'Falta 1 linha' : `Faltam ${missing.length} linhas`} que deveriam aparecer.`)
  }
  if (extra.length > 0) {
    messages.push(`${extra.length === 1 ? 'Sobra 1 linha' : `Sobram ${extra.length} linhas`} que não deveriam estar aí.`)
  }

  if (got.length === want.length) {
    const differing = expected.columns
      .map((c, i) => ({ name: c.name, same: columnFingerprint(want, i) === columnFingerprint(got, i) }))
      .filter((c) => !c.same)
      .map((c) => c.name)
    if (differing.length > 0 && differing.length < width) {
      messages.push(`Os valores diferem na coluna ${differing.join(', ')}.`)
    }
  }

  return {
    correct: false,
    messages,
    sampleExtra: extra.length > 0 ? actualRows[extra[0]!] : undefined,
    sampleMissing: missing.length > 0 ? expected.rows[missing[0]!] : undefined,
  }
}
