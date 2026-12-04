import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { expectedOf, grade } from '../../src/engine/grading'
import { SandboxedRunner } from '../../src/engine/sandbox'
import type { QueryRun } from '../../src/engine/types'
import { CHAPTER_7 } from '../../src/stories/jacaranda-bank/chapter-7'
import { generateWorld } from '../../src/stories/jacaranda-bank/seed'

const world = generateWorld()
const mission = (id: string) => CHAPTER_7.missions.find((m) => m.id === id)!
const FRAUD = "kind = 'pix_out' AND device_id IS NULL"
const NETWORK = [world.truth.finalAccountId, ...world.truth.intermediateAccountIds, ...world.truth.muleAccountIds]

describe('jacaranda chapter 7', () => {
  let runner: SandboxedRunner

  beforeAll(async () => {
    const db = new PGlite()
    await db.exec(world.sql)
    runner = new SandboxedRunner(db)
  })

  const attempt = async (id: string, sql: string): Promise<QueryRun> => {
    const out = await runner.run(sql, { verify: mission(id).verify })
    if (!out.ok) throw new Error(`${out.error.message}\n${sql}`)
    return out
  }
  const passes = async (id: string, sql: string) => {
    const m = mission(id)
    const expected = expectedOf(m, await attempt(id, m.solution))
    return grade(m, expected, await attempt(id, sql)).correct
  }

  it('names the real network accounts in the tasks', () => {
    const listed = mission('j7-block-network').task.match(/\d{3}(, \d{3})+/)![0].split(', ').map(Number)
    expect(listed.sort()).toEqual([...NETWORK].sort())
  })

  it('the network starts active, so blocking it changes something', async () => {
    const out = await runner.run(`select count(*) from accounts where id in (${NETWORK.join(',')}) and status = 'active'`)
    expect(out.ok && out.result.rows[0]).toEqual(['9'])
  })

  it('j7-freeze: an UPDATE without WHERE fails', async () => {
    expect(await passes('j7-freeze', "update accounts set status = 'blocked' where id = 414 returning id")).toBe(true)
    expect(await passes('j7-freeze', "update accounts set status = 'blocked'")).toBe(false)
  })

  it('j7-block-network: a subquery works, a missing account fails', async () => {
    const viaTree = `update accounts set status = 'blocked' where id in (
      select distinct counterparty_account_id from transactions where ${FRAUD}) or id in (414, 482, 486)`
    expect(await passes('j7-block-network', viaTree)).toBe(true)
    expect(await passes('j7-block-network', "update accounts set status = 'blocked' where id in (414, 482, 486)")).toBe(false)
  })

  it('j7-credit: crediting every pix sender fails', async () => {
    const tooBroad = "update accounts a set balance = a.balance + t.amount from transactions t where t.account_id = a.id and t.kind = 'pix_out'"
    expect(await passes('j7-credit', tooBroad)).toBe(false)
    const before = await runner.run('select sum(balance) from accounts', { verify: 'select 1' })
    const after = await attempt('j7-credit', mission('j7-credit').solution)
    const sum = after.verify!.rows.reduce((s, r) => s + Math.round(Number(r[1]) * 100), 0)
    const was = Math.round(Number(before.ok && before.result.rows[0]![0]) * 100)
    expect((sum - was) / 100).toBeCloseTo(196224.15, 2)
  })

  it('j7-refunds-table: missing CHECK or a wrong reference fails', async () => {
    const noCheck = `create table refunds (id serial primary key, transaction_id integer not null references transactions (id),
      amount numeric(12,2) not null, refunded_at timestamp not null default now())`
    const wrongRef = `create table refunds (id serial primary key, transaction_id integer not null references accounts (id),
      amount numeric(12,2) not null check (amount > 0), refunded_at timestamp not null default now())`
    expect(await passes('j7-refunds-table', noCheck)).toBe(false)
    expect(await passes('j7-refunds-table', wrongRef)).toBe(false)
  })

  it('j7-atomic: rollback, a missing step or a transaction left open all fail', async () => {
    const m = mission('j7-atomic')
    expect(await passes('j7-atomic', m.solution.replace('COMMIT;', 'ROLLBACK;'))).toBe(false)
    expect(await passes('j7-atomic', m.solution.replace('COMMIT;', ''))).toBe(false)
    expect(await passes('j7-atomic', m.solution.replace(/UPDATE transactions[^;]*;/, ''))).toBe(false)
    expect(await passes('j7-atomic', m.solution.replace(/BEGIN;|COMMIT;/g, ''))).toBe(true)
  })

  it('j7-index: starts as a Seq Scan, and an index on another column fails', async () => {
    const before = await attempt('j7-index', 'select 1')
    expect(before.verify!.rows.map((r) => r[0]).join(' ')).toMatch(/Seq Scan/)
    expect(await passes('j7-index', 'create index on transactions (account_id)')).toBe(false)
  })

  it('j7-closing: rolling back or skipping a step fails', async () => {
    const m = mission('j7-closing')
    expect(await passes('j7-closing', m.solution.replace('COMMIT;', 'ROLLBACK;'))).toBe(false)
    expect(await passes('j7-closing', m.solution.replace(/UPDATE accounts a[^;]*;/, ''))).toBe(false)
  })
})
