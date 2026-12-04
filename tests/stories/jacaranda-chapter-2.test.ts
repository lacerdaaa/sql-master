import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { SandboxedRunner } from '../../src/engine/sandbox'
import type { QueryResult } from '../../src/engine/types'
import { CHAPTER_2 } from '../../src/stories/jacaranda-bank/chapter-2'
import { generateWorld } from '../../src/stories/jacaranda-bank/seed'

const world = generateWorld()
const mission = (id: string) => CHAPTER_2.missions.find((m) => m.id === id)!
const ids = (list: string) => list.split(',').map((s) => Number(s.trim()))

describe('jacaranda chapter 2', () => {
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

  it('names the real mule accounts in every briefing and task', () => {
    const listed = mission('j2-pop-up').task.match(/\d{3}(, \d{3})+/)![0]
    expect(ids(listed)).toEqual(world.truth.muleAccountIds)
  })

  it('j2-damage matches the clue', async () => {
    const [row] = (await run(mission('j2-damage').solution)).rows
    expect(Number(row![0])).toBe(40)
    expect(row![1]).toBe('196224.15')
    expect(row![2]).toBe('4905.60')
    expect(String(row![3]).startsWith('2026-11-03 01:')).toBe(true)
    expect(String(row![4]).startsWith('2026-11-29')).toBe(true)
  })

  it('j2-split shows a 7-7-7-7-6-6 rotation of about R$ 30 mil', async () => {
    const rows = (await run(mission('j2-split').solution)).rows
    expect(rows.map((r) => Number(r[1])).sort()).toEqual([6, 6, 7, 7, 7, 7])
    for (const r of rows) expect(Number(r[2])).toBeGreaterThan(28_000)
  })

  it('j2-pop-up: opened 1–6 november, all under R$ 300', async () => {
    const [row] = (await run(mission('j2-pop-up').solution)).rows
    expect(String(row![0]).startsWith('2026-11-01')).toBe(true)
    expect(String(row![1]).startsWith('2026-11-06')).toBe(true)
    expect(Number(row![2])).toBeLessThan(300)
  })

  it('j2-clock: only hours 1 to 4', async () => {
    const hours = (await run(mission('j2-clock').solution)).rows.map((r) => Number(r[0]))
    expect(hours).toEqual([1, 2, 3, 4])
  })

  it('j2-nights: 25 nights, 13 with two or more, four on sunday', async () => {
    const all = await run("select count(distinct created_at::date) from transactions where kind = 'pix_out' and device_id is null")
    expect(Number(all.rows[0]![0])).toBe(25)
    const rows = (await run(mission('j2-nights').solution)).rows
    expect(rows).toHaveLength(13)
    expect(rows[rows.length - 1]).toEqual(['2026-11-29', '4'])
  })

  it('j2-mules-out: mules forward ~95% only to the intermediates', async () => {
    const rows = (await run(mission('j2-mules-out').solution)).rows
    const destinations = [...new Set(rows.map((r) => r[1] as number))].sort((a, b) => a - b)
    expect(destinations).toEqual(world.truth.intermediateAccountIds)
    expect(mission('j2-mules-out').clue.body).toContain(world.truth.intermediateAccountIds.join(' e '))
    const sent = rows.reduce((s, r) => s + Number(r[3]), 0)
    expect(sent / 196224.15).toBeCloseTo(0.95, 2)
  })

  it('j2-second-hop: one destination each, the final account', async () => {
    expect(mission('j2-second-hop').task).toContain(world.truth.intermediateAccountIds.join(' e '))
    const rows = (await run(mission('j2-second-hop').solution)).rows
    expect(rows.map((r) => Number(r[2]))).toEqual([1, 1])
    const dest = await run(
      `select distinct counterparty_account_id from transactions where account_id in (${world.truth.intermediateAccountIds.join(',')})`,
    )
    expect(dest.rows).toEqual([[world.truth.finalAccountId]])
    expect(mission('j2-second-hop').clue.body).toContain(String(world.truth.finalAccountId))
  })

  it('j2-funnel: only the intermediates and the final account pass R$ 40 mil', async () => {
    const rows = (await run(mission('j2-funnel').solution)).rows.map((r) => r[0] as number).sort((a, b) => a - b)
    expect(rows).toEqual([...world.truth.intermediateAccountIds, world.truth.finalAccountId].sort((a, b) => a - b))
  })

  it('the final account was opened in 2025', async () => {
    const res = await run(`select opened_at from accounts where id = ${world.truth.finalAccountId}`)
    expect(String(res.rows[0]![0]).startsWith('2025')).toBe(true)
  })
})

describe('jacaranda world timeline', () => {
  let db: PGlite

  beforeAll(async () => {
    db = new PGlite()
    await db.exec(world.sql)
  })

  it('never moves money into or out of an account before it was opened', async () => {
    const res = await db.query(`
      select count(*)::int as n from transactions t
      join accounts src on src.id = t.account_id
      left join accounts dst on dst.id = t.counterparty_account_id
      where t.created_at < src.opened_at or t.created_at < dst.opened_at`)
    expect(res.rows[0]).toEqual({ n: 0 })
  })

  it('never logs a device before its owner became a customer', async () => {
    const res = await db.query(`
      select count(*)::int as n from devices d join customers c on c.id = d.customer_id
      where d.first_seen_at < c.created_at`)
    expect(res.rows[0]).toEqual({ n: 0 })
  })
})
