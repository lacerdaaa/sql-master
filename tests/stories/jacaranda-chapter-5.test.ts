import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { SandboxedRunner } from '../../src/engine/sandbox'
import type { QueryResult } from '../../src/engine/types'
import { CHAPTER_5 } from '../../src/stories/jacaranda-bank/chapter-5'
import { FRAUD_NIGHTS_TOTAL, generateWorld } from '../../src/stories/jacaranda-bank/seed'

const world = generateWorld()
const mission = (id: string) => CHAPTER_5.missions.find((m) => m.id === id)!
const brl = (value: string | number) => `R$ ${Number(value).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
const byFirstColumn = (rows: unknown[][]) => [...rows].sort((a, b) => Number(a[0]) - Number(b[0]))

describe('jacaranda chapter 5', () => {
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

  it('j5-numbered: the rotation only breaks inside a single night', async () => {
    const rows = byFirstColumn((await run(mission('j5-numbered').solution)).rows)
    expect(rows).toHaveLength(FRAUD_NIGHTS_TOTAL)
    const mules = world.truth.muleAccountIds
    // Sort each night's destinations back into rotation order and the sequence must be a clean cycle.
    const nights = new Map<string, number[]>()
    for (const r of rows) {
      const night = String(r[1]).slice(0, 10)
      nights.set(night, [...(nights.get(night) ?? []), r[2] as number])
    }
    let expected = 0
    for (const destinations of nights.values()) {
      const want = destinations.map((_, i) => mules[(expected + i) % mules.length]!)
      expect([...destinations].sort()).toEqual([...want].sort())
      expected += destinations.length
    }
  })

  it('j5-running: passes R$ 100 mil on the 21st fraud, on 18 november', async () => {
    const rows = (await run(mission('j5-running').solution)).rows.sort((a, b) => String(a[1]).localeCompare(String(b[1])))
    const index = rows.findIndex((r) => Number(r[3]) > 100_000)
    expect(index + 1).toBe(21)
    expect(String(rows[index]![1]).slice(0, 10)).toBe('2026-11-18')
  })

  it('j5-gaps: the clue matches the min and max pause', async () => {
    expect((await run(mission('j5-gaps').solution)).rows[0]).toEqual(['00:25:21', '1 day 23:09:19'])
  })

  it('j5-top-losses: the biggest loss is 79 cents under the alert', async () => {
    const rows = (await run(mission('j5-top-losses').solution)).rows
    expect(rows).toHaveLength(3)
    const top = rows.find((r) => Number(r[2]) === 1)!
    expect(5000 - Number(top[1])).toBeCloseTo(0.79, 2)
    expect(mission('j5-top-losses').clue.body).toContain(brl(top[1] as string))
  })

  it('j5-first-per-mule: each mule starts 3–7 november, after it was opened', async () => {
    const rows = (await run(mission('j5-first-per-mule').solution)).rows
    expect(rows).toHaveLength(6)
    for (const [account, firstAt] of rows) {
      const opened = await run(`select opened_at from accounts where id = ${account}`)
      expect(String(firstAt) > String(opened.rows[0]![0])).toBe(true)
      expect(String(firstAt).slice(0, 10) >= '2026-11-03').toBe(true)
      expect(String(firstAt).slice(0, 10) <= '2026-11-07').toBe(true)
    }
  })

  it('j5-nights: sunday is the worst night, about double any other', async () => {
    const rows = (await run(mission('j5-nights').solution)).rows
    const worst = [...rows].sort((a, b) => Number(b[2]) - Number(a[2]))
    expect(worst[0]![0]).toBe('2026-11-29')
    expect(mission('j5-nights').clue.body).toContain(brl(worst[0]![2] as string))
    expect(Number(worst[0]![2]) / Number(worst[1]![2])).toBeGreaterThan(1.9)
    const last = rows.find((r) => r[0] === '2026-11-29')!
    expect(last[3]).toBe('196224.15')
  })

  it('j5-police-report: forty numbered rows ending at the full total', async () => {
    const rows = byFirstColumn((await run(mission('j5-police-report').solution)).rows)
    expect(rows).toHaveLength(FRAUD_NIGHTS_TOTAL)
    expect(rows[rows.length - 1]![5]).toBe('196224.15')
    expect(mission('j5-police-report').clue.body).toContain(brl('196224.15'))
  })
})
