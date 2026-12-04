import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { SandboxedRunner } from '../../src/engine/sandbox'
import type { QueryResult } from '../../src/engine/types'
import { CHAPTER_4 } from '../../src/stories/jacaranda-bank/chapter-4'
import { FRAUD_NIGHTS_TOTAL, generateWorld } from '../../src/stories/jacaranda-bank/seed'

const world = generateWorld()
const mission = (id: string) => CHAPTER_4.missions.find((m) => m.id === id)!
const brl = (value: string | number) => `R$ ${Number(value).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`

/** '00:09:48' -> '9min48s' */
const asMinutes = (interval: string) => {
  const [, m, s] = interval.split(':').map(Number)
  return `${m}min${String(s).padStart(2, '0')}s`
}

describe('jacaranda chapter 4', () => {
  let runner: SandboxedRunner
  const run = async (sql: string): Promise<QueryResult> => {
    const out = await runner.run(sql)
    if (!out.ok) throw new Error(`${out.error.message}\n${sql}`)
    return out.result
  }

  beforeAll(async () => {
    const db = new PGlite()
    await db.exec(world.sql)
    runner = new SandboxedRunner(db)
  })

  it('j4-same-phone: only the six mules share the phone', async () => {
    const rows = (await run(mission('j4-same-phone').solution)).rows
    expect(rows).toHaveLength(6)
    const owners = await run(`select customer_id from accounts where id in (${world.truth.muleAccountIds.join(',')}) order by customer_id`)
    expect(rows.map((r) => r[0]).sort()).toEqual(owners.rows.map((r) => r[0]))
  })

  it('j4-rafael-nights: forty accounts out of 59 accesses', async () => {
    expect((await run(mission('j4-rafael-nights').solution)).rows).toHaveLength(FRAUD_NIGHTS_TOTAL)
    const total = await run("select count(*) from access_logs where employee_id = 3 and extract(hour from accessed_at) < 6")
    expect(mission('j4-rafael-nights').clue.body).toContain(`Os ${Number(total.rows[0]![0])} acessos`)
  })

  it('j4-same-forty and j4-before: every fraud is covered', async () => {
    for (const id of ['j4-same-forty', 'j4-before']) {
      const ids = (await run(mission(id).solution)).rows.map((r) => r[0] as number).sort((a, b) => a - b)
      expect(ids).toEqual([...world.truth.fraudTransactionIds].sort((a, b) => a - b))
    }
  })

  it('j4-before: nobody else opened a victim account in the hour before', async () => {
    const res = await run(`
      select count(*) from transactions t where t.kind = 'pix_out' and t.device_id is null and exists (
        select 1 from access_logs l where l.employee_id <> 3 and l.account_id = t.account_id
          and l.accessed_at between t.created_at - interval '1 hour' and t.created_at)`)
    expect(Number(res.rows[0]![0])).toBe(0)
  })

  it('j4-minutes: the clue quotes the real min and max gaps', async () => {
    const [row] = (await run(mission('j4-minutes').solution)).rows
    const clue = mission('j4-minutes').clue.body
    expect(clue).toContain(asMinutes(String(row![0])))
    expect(clue).toContain(asMinutes(String(row![1])))
  })

  it('j4-where-money: the four amounts in the clue add up', async () => {
    const [row] = (await run(mission('j4-where-money').solution)).rows
    const [stolen, arrived, withdrawn, balance] = row!.map(String)
    const clue = mission('j4-where-money').clue.body
    for (const v of [stolen, arrived, withdrawn, balance]) expect(clue).toContain(brl(v!))
    const opening = Number(balance) - Number(arrived) + Number(withdrawn)
    expect(opening).toBeGreaterThan(1500)
    expect(opening).toBeLessThan(4000)
  })

  it('j4-no-alibi: 59 night accesses, none innocent', async () => {
    expect((await run(mission('j4-no-alibi').solution)).rows).toEqual([['59', '0']])
  })
})
