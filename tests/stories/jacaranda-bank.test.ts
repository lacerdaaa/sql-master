import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { expectedOf, grade, runOptionsFor } from '../../src/engine/grading'
import { SandboxedRunner } from '../../src/engine/sandbox'
import type { QueryResult, QueryRun } from '../../src/engine/types'
import { JACARANDA_BANK } from '../../src/stories/jacaranda-bank'
import { FRAUD_NIGHTS_TOTAL, generateWorld, LEGIT_IN_BAND, MULE_COUNT } from '../../src/stories/jacaranda-bank/seed'

const world = generateWorld()
const missions = JACARANDA_BANK.chapters.flatMap((c) => c.missions)
const mission = (id: string) => missions.find((m) => m.id === id)!

describe('jacaranda bank world', () => {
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

  it('is deterministic', () => {
    expect(generateWorld().sql).toBe(world.sql)
  })

  it('documents every table and column that exists', async () => {
    const res = await run(
      "select table_name, column_name from information_schema.columns where table_schema = 'public' order by table_name, ordinal_position",
    )
    const actual = res.rows.map(([t, c]) => `${t}.${c}`).sort()
    const documented = JACARANDA_BANK.schema.flatMap((t) => t.columns.map((c) => `${t.name}.${c.name}`)).sort()
    expect(documented).toEqual(actual)
  })

  describe.each(missions.map((m) => [m.id, m] as const))('mission %s', (_, m) => {
    const attempt = async (sql: string, purpose: 'reference' | 'attempt' = 'attempt'): Promise<QueryRun> => {
      const out = await runner.run(sql, runOptionsFor(m, purpose))
      if (!out.ok) throw new Error(`${out.error.message}\n${sql}`)
      return out
    }

    it('has a solution that runs, shows something and passes its own check', async () => {
      const reference = await attempt(m.solution, 'reference')
      const expected = expectedOf(m, reference)
      expect(expected?.rows.length).toBeGreaterThan(0)
      expect(grade(m, expected, reference).correct).toBe(true)
    })

    it('reveals every hint except on boss missions', () => {
      if (m.boss) expect(m.hints).toHaveLength(0)
      else expect(m.hints).toHaveLength(3)
    })

    it('ends its last hint with a query that passes', async () => {
      if (m.boss) return
      const expected = expectedOf(m, await attempt(m.solution, 'reference'))
      const fromHint = await attempt(m.hints[m.hints.length - 1]!)
      expect(grade(m, expected, fromHint).correct).toBe(true)
    })

    it('does not pass with an empty-handed attempt', async () => {
      const expected = expectedOf(m, await attempt(m.solution, 'reference'))
      expect(grade(m, expected, await attempt('SELECT 1 WHERE false')).correct).toBe(false)
    })
  })

  it('j1-badge lists 14 employees', async () => {
    expect((await run(mission('j1-badge').solution)).rows).toHaveLength(14)
  })

  it('j1-big-ones has no fraud in it', async () => {
    const ids = (await run(mission('j1-big-ones').solution)).rows.map((r) => r[0])
    expect(ids.some((id) => world.truth.fraudTransactionIds.includes(id as number))).toBe(false)
  })

  it('j1-sunday shows exactly four frauds in the top 10, without ties at the cut', async () => {
    const top = await run(
      "select id, amount from transactions where created_at >= '2026-11-29' and created_at < '2026-11-30' order by amount desc limit 11",
    )
    const amounts = top.rows.map((r) => Number(r[1]))
    expect(new Set(amounts).size).toBe(amounts.length)
    const ids = top.rows.slice(0, 10).map((r) => r[0] as number)
    expect(ids.filter((id) => world.truth.fraudTransactionIds.includes(id))).toHaveLength(4)
  })

  it('j1-under-radar matches its clue: 48 rows, 40 at night', async () => {
    const rows = (await run(mission('j1-under-radar').solution)).rows
    expect(rows).toHaveLength(FRAUD_NIGHTS_TOTAL + LEGIT_IN_BAND)
    const night = rows.filter((r) => Number(String(r[4]).slice(11, 13)) < 5)
    expect(night).toHaveLength(FRAUD_NIGHTS_TOTAL)
    expect(mission('j1-under-radar').clue.body).toContain(`${FRAUD_NIGHTS_TOTAL + LEGIT_IN_BAND} transações`)
  })

  it('j1-jargon and j1-no-device find exactly the frauds', async () => {
    for (const id of ['j1-jargon', 'j1-no-device']) {
      const ids = (await run(mission(id).solution)).rows.map((r) => r[0] as number).sort((a, b) => a - b)
      expect(ids).toEqual([...world.truth.fraudTransactionIds].sort((a, b) => a - b))
    }
  })

  it('j1-jargon needs ILIKE: plain LIKE misses rows', async () => {
    const like = await run("select id from transactions where description like '%ajuste operacional%'")
    expect(like.rows.length).toBeLessThan(FRAUD_NIGHTS_TOTAL)
  })

  it('j1-no-device: = NULL returns nothing', async () => {
    const wrong = await run("select id from transactions where kind = 'pix_out' and device_id = null")
    expect(wrong.rows).toHaveLength(0)
  })

  it('j1-follow-money finds the six mule accounts', async () => {
    const rows = (await run(mission('j1-follow-money').solution)).rows.map((r) => r[0] as number).sort((a, b) => a - b)
    expect(rows).toHaveLength(MULE_COUNT)
    expect(rows).toEqual(world.truth.muleAccountIds)
  })

  it('the stolen total matches "quase R$ 200 mil"', async () => {
    const res = await run("select sum(amount) from transactions where kind = 'pix_out' and device_id is null")
    const total = Number(res.rows[0]![0])
    expect(total).toBeGreaterThan(190_000)
    expect(total).toBeLessThan(200_000)
  })

  it('keeps the insider in the access logs before every fraud', async () => {
    const res = await run(`
      select count(*) from transactions t
      where t.id in (${world.truth.fraudTransactionIds.join(',')})
        and exists (
          select 1 from access_logs l
          where l.employee_id = 3 and l.account_id = t.account_id
            and l.accessed_at between t.created_at - interval '1 hour' and t.created_at
        )`)
    expect(Number(res.rows[0]![0])).toBe(FRAUD_NIGHTS_TOTAL)
  })
})
