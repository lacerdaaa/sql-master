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

  it('emulates COMMIT inside the script, then still rolls everything back', async () => {
    const out = await runner.run('begin; delete from t where id = 1; commit; select count(*) from t')
    expect(out.ok && out.result.rows[0]).toEqual(['1'])
    expect(out.ok && out.log.map((l) => l.command)).toEqual(['BEGIN', 'DELETE', 'COMMIT', 'SELECT'])
    const after = await runner.run('select count(*) from t')
    expect(after.ok && after.result.rows[0]).toEqual(['2'])
  })

  it('emulates ROLLBACK and ROLLBACK TO SAVEPOINT', async () => {
    const out = await runner.run(`
      begin;
      delete from t where id = 1;
      savepoint s;
      delete from t where id = 2;
      rollback to savepoint s;
      commit;
      select id from t order by id`)
    expect(out.ok && out.result.rows).toEqual([[2]])
    const rolled = await runner.run('begin; delete from t; rollback; select count(*) from t')
    expect(rolled.ok && rolled.result.rows[0]).toEqual(['2'])
  })

  it('discards a transaction left open, with a notice', async () => {
    const out = await runner.run('begin; delete from t', { verify: 'select count(*) from t' })
    expect(out.ok && out.verify?.rows[0]).toEqual(['2'])
    expect(out.ok && out.notices.join(' ')).toMatch(/sem COMMIT/)
  })

  it('runs the verification query after the script, inside the same transaction', async () => {
    const out = await runner.run("update t set amount = 1 where id = 2 returning id", {
      verify: 'select id, amount from t order by id',
    })
    expect(out.ok && out.result.rows).toEqual([[2]])
    expect(out.ok && out.verify?.rows).toEqual([
      [1, '10.50'],
      [2, '1.00'],
    ])
    expect(out.ok && out.log).toEqual([{ command: 'UPDATE', rows: 1 }])
  })

  it('reports a verification that cannot run as a notice, without failing the script', async () => {
    const out = await runner.run('select 1', { verify: 'select * from missing_table' })
    expect(out.ok).toBe(true)
    expect(out.ok && out.verify).toBeUndefined()
    expect(out.ok && out.notices.join(' ')).toMatch(/missing_table/)
  })

  it('names statements without columns by their keyword', async () => {
    const out = await runner.run('create table copy as select * from t; select count(*) from copy')
    expect(out.ok && out.log.map((l) => l.command)).toEqual(['CREATE', 'SELECT'])
  })

  it('runs the mission setup before the script', async () => {
    const out = await runner.run('select count(*) from staged', {
      setup: 'create table staged as select * from t where id = 1',
    })
    expect(out.ok && out.result.rows[0]).toEqual(['1'])
    const gone = await runner.run('select 1 from staged')
    expect(gone.ok).toBe(false)
  })

  it('refuses a setup that controls transactions, which would escape the sandbox', async () => {
    const out = await runner.run('select 1', { setup: 'begin; delete from t; commit' })
    expect(out.ok).toBe(false)
    const after = await runner.run('select count(*) from t')
    expect(after.ok && after.result.rows[0]).toEqual(['2'])
  })

  it('reports a failing setup as such', async () => {
    const out = await runner.run('select 1', { setup: 'selec 1' })
    expect(out.ok).toBe(false)
    expect(!out.ok && out.error.message).toMatch(/preparação da missão/)
  })

  it('runs the script twice when asked, and explains a failure on the second pass', async () => {
    const twice = await runner.run('insert into t values (9, 1, now())', {
      runTwice: true,
      verify: 'select count(*) from t',
    })
    expect(twice.ok).toBe(false)
    expect(!twice.ok && twice.error.message).toMatch(/segunda execução/)

    const idempotent = await runner.run('insert into t values (9, 1, now()) on conflict (id) do nothing', {
      runTwice: true,
      verify: 'select count(*) from t',
    })
    expect(idempotent.ok && idempotent.verify?.rows[0]).toEqual(['3'])
    expect(idempotent.ok && idempotent.log.map((l) => l.command)).toEqual(['INSERT', '— 2ª execução —', 'INSERT'])
  })

  it('stops at the failing statement and says which one it was', async () => {
    const out = await runner.run('delete from t where id = 1; selec 1; delete from t')
    expect(out.ok).toBe(false)
    if (out.ok) return
    expect(out.error.message).toMatch(/^Comando 2 de 3/)
    expect(out.log).toEqual([{ command: 'DELETE', rows: 1 }])
    const after = await runner.run('select count(*) from t')
    expect(after.ok && after.result.rows[0]).toEqual(['2'])
  })

  it('refuses statements that would break the sandbox', async () => {
    const out = await runner.run('prepare transaction x')
    expect(out.ok).toBe(false)
  })

  it('refuses empty input', async () => {
    const out = await runner.run('   ')
    expect(out.ok).toBe(false)
  })
})
