import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { SandboxedRunner } from '../../src/engine/sandbox'

describe('SandboxedRunner', () => {
  let db: PGlite
  let runner: SandboxedRunner

  beforeAll(async () => {
    db = new PGlite()
    await db.exec(`
      create table t (id int primary key, amount numeric(10,2), at timestamp);
      insert into t values (1, 10.50, '2026-11-29 01:12:00'), (2, 4999.99, '2026-11-29 14:00:00');
    `)
    runner = new SandboxedRunner(db)
  })

  it('returns columns and array rows', async () => {
    const out = await runner.run('select id, amount from t order by id')
    expect(out.ok).toBe(true)
    if (!out.ok) return
    expect(out.result.columns.map((c) => c.name)).toEqual(['id', 'amount'])
    expect(out.result.rows).toEqual([
      [1, '10.50'],
      [2, '4999.99'],
    ])
  })

  it('keeps timestamps as postgres text', async () => {
    const out = await runner.run('select at from t where id = 1')
    expect(out.ok && out.result.rows[0]).toEqual(['2026-11-29 01:12:00'])
  })

  it('keeps duplicated column names apart', async () => {
    const out = await runner.run('select a.id, b.id from t a join t b on b.id = a.id + 1')
    expect(out.ok && out.result.rows).toEqual([[1, 2]])
  })

  it('shows the last statement that returned columns', async () => {
    const out = await runner.run('select 1 as first; select 2 as second')
    expect(out.ok && out.result.columns[0]?.name).toBe('second')
  })

  it('rolls back every change', async () => {
    const del = await runner.run('delete from t; select count(*) as n from t')
    expect(del.ok && del.result.rows[0]).toEqual(['0'])
    const after = await runner.run('select count(*) from t')
    expect(after.ok && after.result.rows[0]).toEqual(['2'])
  })

  it('reports postgres errors and stays usable', async () => {
    const out = await runner.run('selec 1')
    expect(out.ok).toBe(false)
    if (out.ok) return
    expect(out.error.message).toMatch(/syntax error/)
    expect(out.error.code).toBe('42601')
    const next = await runner.run('select 1 as ok')
    expect(next.ok).toBe(true)
  })

  it('refuses transaction control', async () => {
    const out = await runner.run('delete from t; commit')
    expect(out.ok).toBe(false)
    const after = await runner.run('select count(*) from t')
    expect(after.ok && after.result.rows[0]).toEqual(['2'])
  })

  it('refuses empty input', async () => {
    const out = await runner.run('   ')
    expect(out.ok).toBe(false)
  })
})
