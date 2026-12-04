import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { expectedOf, grade, runOptionsFor } from '../../src/engine/grading'
import { SandboxedRunner } from '../../src/engine/sandbox'
import type { QueryRun } from '../../src/engine/types'
import { CHAPTER_6 } from '../../src/stories/safra/chapter-6'
import { CLOSE_VERSIONS, HISTORY_TABLE, OPEN_VERSIONS } from '../../src/stories/safra/history'
import { generateSafra, NOOP_CHANGES, PRODUCER_MOVES, PRODUCER_RENAMES } from '../../src/stories/safra/seed'

const world = generateSafra()
const mission = (id: string) => CHAPTER_6.missions.find((m) => m.id === id)!

describe('safra chapter 6', () => {
  let runner: SandboxedRunner
  const attempt = async (id: string, sql: string, purpose: 'reference' | 'attempt' = 'attempt'): Promise<QueryRun> => {
    const out = await runner.run(sql, runOptionsFor(mission(id), purpose))
    if (!out.ok) throw new Error(`${out.error.message}\n${sql}`)
    return out
  }
  const passes = async (id: string, sql: string) => {
    const m = mission(id)
    const expected = expectedOf(m, await attempt(id, m.solution, 'reference'))
    const out = await runner.run(sql, runOptionsFor(m, 'attempt'))
    return out.ok && grade(m, expected, out).correct
  }

  beforeAll(async () => {
    const db = new PGlite()
    await db.exec(world.sql)
    runner = new SandboxedRunner(db)
  })

  it('s6-real-changes: twelve real changes out of fifteen, as the clue says', async () => {
    const rows = (await attempt('s6-real-changes', mission('s6-real-changes').solution)).result.rows
    expect(rows).toHaveLength(PRODUCER_MOVES + PRODUCER_RENAMES)
    const clue = mission('s6-real-changes').clue.body
    expect(clue).toContain(`Das ${PRODUCER_MOVES + PRODUCER_RENAMES + NOOP_CHANGES} alterações`)
    expect(clue).toContain(`${PRODUCER_MOVES} produtores mudaram`)
  })

  it('s6-history-table: no partial index or no initial load fails', async () => {
    const noIndex = HISTORY_TABLE.replace(/CREATE UNIQUE INDEX[^;]*;/, '')
    expect(await passes('s6-history-table', noIndex)).toBe(false)
    const noLoad = HISTORY_TABLE.replace(/INSERT INTO[\s\S]*$/, '')
    expect(await passes('s6-history-table', noLoad)).toBe(false)
  })

  it('s6-close: closing every changed record without checking real changes fails', async () => {
    const careless = CLOSE_VERSIONS.replace(/\n\s+AND \(h\.name[^;]*;/, ';')
    expect(await passes('s6-close', careless)).toBe(false)
  })

  it('s6-open: the clue counts the versions', async () => {
    const rows = (await attempt('s6-open', mission('s6-open').solution, 'reference')).verify!.rows
    expect(rows).toHaveLength(120 + PRODUCER_MOVES + PRODUCER_RENAMES)
    expect(rows.filter((r) => r[6] === true)).toHaveLength(120)
  })

  it('s6-as-of: every delivery finds one version, and the current-state shortcut differs as the clue says', async () => {
    const asOf: Record<string, number> = Object.fromEntries((await attempt('s6-as-of', mission('s6-as-of').solution)).result.rows.map((r) => [r[0], Number(r[1])]))
    const total = Object.values(asOf).reduce((a, b) => a + b, 0)
    const all = await runner.run('select sum(net_kg) from fact_delivery', { setup: mission('s6-as-of').setup })
    expect(total).toBe(Number(all.ok && all.result.rows[0]![0]))
    const current = await runner.run(
      `select h.state, sum(f.net_kg) from fact_delivery f join dim_contract c on c.contract_sk = f.contract_sk
       join dim_producer_history h on h.producer_sk = c.producer_sk and h.is_current group by 1`,
      { setup: mission('s6-as-of').setup },
    )
    const now: Record<string, number> = Object.fromEntries((current.ok ? current.result.rows : []).map((r) => [r[0], Number(r[1])]))
    const extraTons = (now.MS! - asOf.MS!) / 1000
    expect(extraTons).toBeGreaterThan(2400)
    expect(extraTons).toBeLessThan(2500)
    expect(await passes('s6-as-of', `select h.state, sum(f.net_kg) from fact_delivery f join dim_contract c on c.contract_sk = f.contract_sk join dim_producer_history h on h.producer_sk = c.producer_sk and h.is_current group by 1`)).toBe(false)
  })

  it('s6-scd-run: opening without closing breaks the unique current version', async () => {
    const out = await runner.run(`BEGIN;\n${OPEN_VERSIONS.replace(/WHERE NOT EXISTS[\s\S]*;$/, ';')}\nCOMMIT;`, runOptionsFor(mission('s6-scd-run'), 'attempt'))
    expect(out.ok).toBe(false)
  })
})
