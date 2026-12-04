import { describe, expect, it } from 'vitest'
import { Random } from '../../src/engine/random'
import { insertRows, literal } from '../../src/engine/sql-builder'

describe('Random', () => {
  it('is deterministic for a seed', () => {
    const a = new Random(42)
    const b = new Random(42)
    expect(Array.from({ length: 5 }, () => a.next())).toEqual(Array.from({ length: 5 }, () => b.next()))
  })

  it('keeps ints and cents within bounds', () => {
    const r = new Random(1)
    for (let i = 0; i < 1000; i++) {
      const n = r.int(3, 7)
      expect(n).toBeGreaterThanOrEqual(3)
      expect(n).toBeLessThanOrEqual(7)
      const c = r.cents(4800, 4999.99)
      expect(c).toBeGreaterThanOrEqual(4800)
      expect(c).toBeLessThanOrEqual(4999.99)
    }
  })
})

describe('sql builder', () => {
  it('escapes literals', () => {
    expect(literal("D'Ávila")).toBe("'D''Ávila'")
    expect(literal(null)).toBe('NULL')
    expect(literal(12.5)).toBe('12.5')
  })

  it('batches inserts', () => {
    const sql = insertRows('t', ['a'], [[1], [2], [3]], 2)
    expect(sql.match(/INSERT INTO/g)).toHaveLength(2)
  })
})
