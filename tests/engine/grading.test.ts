import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { expectedOf, grade, isScriptMission, runOptionsFor } from '../../src/engine/grading'
import { SandboxedRunner } from '../../src/engine/sandbox'
import type { Mission, QueryRun } from '../../src/engine/types'

function mission(patch: Partial<Mission>): Mission {
  return {
    id: 'm',
    title: 'm',
    concepts: [],
    briefing: [],
    task: '',
    lesson: { title: '', body: '', example: '' },
    solution: '',
    check: {},
    hints: [],
    xp: 100,
    clue: { title: '', body: '' },
    ...patch,
  }
}

describe('grade', () => {
  let runner: SandboxedRunner
  const run = async (sql: string, verify?: string): Promise<QueryRun> => {
    const out = await runner.run(sql, { verify })
    if (!out.ok) throw new Error(out.error.message)
    return out
  }

  beforeAll(async () => {
    const db = new PGlite()
    await db.exec(`
      create table accounts (id int primary key, status text not null, balance numeric(10,2) not null);
      insert into accounts values (1, 'active', 10), (2, 'active', 20), (3, 'blocked', 30);
      create table events (id int primary key, account_id int not null);
      insert into events select g, (g % 3) + 1 from generate_series(1, 5000) g;
      analyze;
    `)
    runner = new SandboxedRunner(db)
  })

  it('grades query missions by their result', async () => {
    const m = mission({ solution: 'select id from accounts where status = $$active$$' })
    expect(isScriptMission(m)).toBe(false)
    const expected = expectedOf(m, await run(m.solution))
    expect(grade(m, expected, await run('select id from accounts where id < 3')).correct).toBe(true)
    expect(grade(m, expected, await run('select id from accounts')).correct).toBe(false)
  })

  it('grades script missions by the state the verification query sees', async () => {
    const m = mission({
      solution: "update accounts set status = 'blocked' where id = 2",
      verify: 'select id, status from accounts',
    })
    expect(isScriptMission(m)).toBe(true)
    const expected = expectedOf(m, await run(m.solution, m.verify))
    const right = await run("begin; update accounts set status = 'blocked' where balance = 20 returning id; commit", m.verify)
    expect(grade(m, expected, right).correct).toBe(true)

    const tooMuch = grade(m, expected, await run("update accounts set status = 'blocked'", m.verify))
    expect(tooMuch.correct).toBe(false)
    expect(tooMuch.messages[0]).toMatch(/depois do seu script/)

    const rolledBack = await run("begin; update accounts set status = 'blocked' where id = 2; rollback", m.verify)
    expect(grade(m, expected, rolledBack).correct).toBe(false)
  })

  it('grades idempotent missions on the state after running the attempt twice', async () => {
    const m = mission({
      setup: 'create table balances (account_id int primary key, total numeric)',
      solution: 'insert into balances select id, balance from accounts on conflict (account_id) do update set total = excluded.total',
      verify: 'select account_id, total from balances',
      idempotent: true,
    })
    const reference = await runner.run(m.solution, runOptionsFor(m, 'reference'))
    if (!reference.ok) throw new Error(reference.error.message)
    const expected = expectedOf(m, reference)

    const plain = await runner.run('insert into balances select id, balance from accounts', runOptionsFor(m, 'attempt'))
    expect(plain.ok).toBe(false)

    const upsert = await runner.run(
      'insert into balances select id, balance from accounts on conflict (account_id) do nothing',
      runOptionsFor(m, 'attempt'),
    )
    if (!upsert.ok) throw new Error(upsert.error.message)
    expect(grade(m, expected, upsert).correct).toBe(true)
  })

  it('grades plan missions with a pattern on the verification output', async () => {
    const m = mission({
      solution: 'create index on events (account_id)',
      verify: 'explain select * from events where account_id = 2',
      check: { verifyPattern: 'Index' },
    })
    const without = await run('select 1', m.verify)
    expect(grade(m, undefined, without).correct).toBe(false)
    const withIndex = await run('create index events_account on events (account_id)', m.verify)
    expect(grade(m, undefined, withIndex).correct).toBe(true)
  })
})
