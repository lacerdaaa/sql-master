import { describe, expect, it } from 'vitest'
import { checkResult, normalizeValue } from '../../src/engine/checker'
import type { QueryResult, SqlValue } from '../../src/engine/types'

function result(names: string[], rows: SqlValue[][]): QueryResult {
  return { columns: names.map((name) => ({ name, dataTypeId: 25 })), rows, command: 'SELECT', durationMs: 1 }
}

const expected = result(
  ['id', 'amount'],
  [
    [1, '4999.99'],
    [2, '4870.10'],
    [3, '120.00'],
  ],
)

describe('normalizeValue', () => {
  it('treats numbers and numeric text alike', () => {
    expect(normalizeValue(120)).toBe(normalizeValue('120.00'))
    expect(normalizeValue(4870.1)).toBe(normalizeValue('4870.10'))
  })

  it('distinguishes null from the text "null"', () => {
    expect(normalizeValue(null)).not.toBe(normalizeValue('null'))
  })
})

describe('checkResult', () => {
  it('accepts the same rows in any order when order does not matter', () => {
    const actual = result(['id', 'amount'], [expected.rows[2]!, expected.rows[0]!, expected.rows[1]!])
    expect(checkResult(expected, actual, {}).correct).toBe(true)
  })

  it('ignores column names by default', () => {
    const actual = result(['transaction_id', 'valor'], expected.rows)
    expect(checkResult(expected, actual, {}).correct).toBe(true)
  })

  it('accepts columns in a different order', () => {
    const actual = result(
      ['amount', 'id'],
      expected.rows.map(([a, b]) => [b!, a!]),
    )
    expect(checkResult(expected, actual, {}).correct).toBe(true)
  })

  it('requires exact column names when the mission asks for them', () => {
    const named = result(['nome', 'cargo'], [['Ana', 'Analista']])
    const verdict = checkResult(named, result(['full_name', 'role'], [['Ana', 'Analista']]), {
      columnNames: ['nome', 'cargo'],
    })
    expect(verdict.correct).toBe(false)
    expect(verdict.messages.join(' ')).toMatch(/nome, cargo/)
  })

  it('reports a different number of columns', () => {
    const verdict = checkResult(expected, result(['id'], [[1], [2], [3]]), {})
    expect(verdict.correct).toBe(false)
    expect(verdict.messages[0]).toMatch(/2 colunas/)
  })

  it('reports missing rows', () => {
    const verdict = checkResult(expected, result(['id', 'amount'], expected.rows.slice(0, 2)), {})
    expect(verdict.correct).toBe(false)
    expect(verdict.messages.join(' ')).toMatch(/Falta 1 linha/)
  })

  it('reports extra rows with a sample', () => {
    const verdict = checkResult(expected, result(['id', 'amount'], [...expected.rows, [9, '1.00']]), {})
    expect(verdict.correct).toBe(false)
    expect(verdict.messages.join(' ')).toMatch(/Sobra 1 linha/)
    expect(verdict.sampleExtra).toEqual([9, '1.00'])
  })

  it('reports wrong order when order matters', () => {
    const actual = result(['id', 'amount'], [...expected.rows].reverse())
    const verdict = checkResult(expected, actual, { orderMatters: true })
    expect(verdict.correct).toBe(false)
    expect(verdict.messages.join(' ')).toMatch(/ordem/)
  })

  it('accepts the right order when order matters', () => {
    expect(checkResult(expected, result(['a', 'b'], expected.rows), { orderMatters: true }).correct).toBe(true)
  })

  it('points to the column with different values', () => {
    const actual = result(
      ['id', 'amount'],
      expected.rows.map(([id]) => [id!, '0']),
    )
    const verdict = checkResult(expected, actual, {})
    expect(verdict.correct).toBe(false)
    expect(verdict.messages.join(' ')).toMatch(/amount/)
  })

  it('handles statements that return no columns', () => {
    const verdict = checkResult(expected, result([], []), {})
    expect(verdict.correct).toBe(false)
    expect(verdict.messages[0]).toMatch(/SELECT/)
  })
})
