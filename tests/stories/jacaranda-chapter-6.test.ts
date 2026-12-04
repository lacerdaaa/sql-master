import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { SandboxedRunner } from '../../src/engine/sandbox'
import type { QueryResult } from '../../src/engine/types'
import { CHAPTER_6 } from '../../src/stories/jacaranda-bank/chapter-6'
import { FRAUD_NIGHTS_TOTAL, generateWorld } from '../../src/stories/jacaranda-bank/seed'

const world = generateWorld()
const mission = (id: string) => CHAPTER_6.missions.find((m) => m.id === id)!
const brl = (value: string | number) => `R$ ${Number(value).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`

describe('jacaranda chapter 6', () => {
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

  it('j6-calendar: four quiet nights, with no insider activity at night', async () => {
    const days = (await run(mission('j6-calendar').solution)).rows.map((r) => String(r[0])).sort()
    expect(days).toEqual(['2026-11-01', '2026-11-02', '2026-11-04', '2026-11-10'])
    const night = await run(`
      select count(*) from access_logs where employee_id = 3 and extract(hour from accessed_at) < 6
        and accessed_at::date in (${days.map((d) => `'${d}'`).join(',')})`)
    expect(Number(night.rows[0]![0])).toBe(0)
  })

  it('j6-one-victim: three hops ending at the final account, amounts quoted in the clue', async () => {
    const rows = (await run(mission('j6-one-victim').solution)).rows.sort((a, b) => Number(a[0]) - Number(b[0]))
    expect(rows.map((r) => Number(r[0]))).toEqual([0, 1, 2])
    expect(rows[2]![2]).toBe(world.truth.finalAccountId)
    const clue = mission('j6-one-victim').clue.body
    for (const r of rows) expect(clue).toContain(brl(r[3] as string))
    const hours = (Date.parse(String(rows[2]![4])) - Date.parse(String(rows[0]![4]))) / 3_600_000
    expect(hours).toBeLessThan(5)
  })

  it('j6-all-chains: every fraud reaches the final account between 1h50 and 6h30', async () => {
    const [row] = (await run(mission('j6-all-chains').solution)).rows
    expect(Number(row![0])).toBe(FRAUD_NIGHTS_TOTAL)
    expect(String(row![1]).startsWith('01:50')).toBe(true)
    expect(String(row![2]).startsWith('06:30')).toBe(true)
  })

  it('j6-all-chains: the hop rule never branches', async () => {
    const res = await run(`
      WITH RECURSIVE hops AS (
        SELECT id AS root, counterparty_account_id, amount, created_at, 0 AS depth FROM transactions WHERE kind = 'pix_out' AND device_id IS NULL
        UNION ALL
        SELECT h.root, t.counterparty_account_id, t.amount, t.created_at, h.depth + 1 FROM hops h JOIN transactions t
          ON t.account_id = h.counterparty_account_id AND t.kind = 'pix_out' AND t.created_at > h.created_at
         AND t.amount IN (ROUND(h.amount * 0.95, 2), ROUND(h.amount * 0.97, 2)))
      SELECT depth, COUNT(*), COUNT(DISTINCT root) FROM hops GROUP BY depth ORDER BY depth`)
    expect(res.rows).toEqual([
      [0, '40', '40'],
      [1, '40', '40'],
      [2, '40', '40'],
    ])
  })

  it('j6-tree: 1, 2, 6 and 40 accounts per level, the bottom being the victims', async () => {
    const rows = (await run(mission('j6-tree').solution)).rows.sort((a, b) => Number(a[0]) - Number(b[0]))
    expect(rows.map((r) => Number(r[1]))).toEqual([1, 2, 6, FRAUD_NIGHTS_TOTAL])
    const bottom = await run(`
      WITH RECURSIVE tree AS (SELECT 414 AS account_id, 0 AS depth UNION SELECT t.account_id, tree.depth + 1 FROM tree
        JOIN transactions t ON t.counterparty_account_id = tree.account_id AND t.kind = 'pix_out' WHERE tree.depth < 3)
      SELECT DISTINCT account_id FROM tree WHERE depth = 3 ORDER BY account_id`)
    expect(bottom.rows.map((r) => r[0])).toEqual(world.truth.victimAccountIds)
  })

  it('j6-limits: only the insider raised limits, minutes after each opening', async () => {
    expect((await run(mission('j6-limits').solution)).rows).toEqual([['Rafael Toledo', '8']])
    const gaps = await run(`
      select max(l.accessed_at - a.opened_at), min(l.accessed_at - a.opened_at) from access_logs l join accounts a on a.id = l.account_id
      where l.action = 'update_limit' and l.account_id in (${[...world.truth.muleAccountIds, ...world.truth.intermediateAccountIds].join(',')})`)
    expect(String(gaps.rows[0]![0]) <= '00:15:00').toBe(true)
    expect(String(gaps.rows[0]![1]) > '00:00:00').toBe(true)
  })

  it('j6-reached: forty victims whose amounts add up to what reached the final account', async () => {
    const rows = (await run(mission('j6-reached').solution)).rows
    expect(rows).toHaveLength(FRAUD_NIGHTS_TOTAL)
    const total = rows.reduce((s, r) => s + Math.round(Number(r[2]) * 100), 0) / 100
    expect(total.toFixed(2)).toBe('180820.52')
    expect(mission('j6-reached').clue.body).toContain(brl(total))
  })
})
