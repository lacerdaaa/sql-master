import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { explainError } from '../../src/engine/error-hints'
import { SandboxedRunner } from '../../src/engine/sandbox'

describe('explainError', () => {
  let runner: SandboxedRunner

  beforeAll(async () => {
    const db = new PGlite()
    await db.exec('create table t (id int, name text, at date)')
    runner = new SandboxedRunner(db)
  })

  it.each([
    ['selec * from t', /sintaxe/],
    ['select nope from t', /coluna não existe/],
    ['select * from nope', /tabela não existe/],
    ["select * from t where id = 'abc'", /formato/],
    ["select * from t where at = '2026-13-45'", /Data/],
  ])('explains %s', async (sql, pattern) => {
    const out = await runner.run(sql)
    expect(out.ok).toBe(false)
    if (out.ok) return
    expect(explainError(out.error)).toMatch(pattern)
  })

  it('returns null for unknown errors', () => {
    expect(explainError({ message: 'x', code: '99999' })).toBeNull()
    expect(explainError({ message: 'x' })).toBeNull()
  })
})
