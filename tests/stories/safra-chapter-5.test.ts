import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { expectedOf, grade, runOptionsFor } from '../../src/engine/grading'
import { SandboxedRunner } from '../../src/engine/sandbox'
import type { QueryRun } from '../../src/engine/types'
import { CHAPTER_5 } from '../../src/stories/safra/chapter-5'
import { ADVANCE_WATERMARK, MERGE_DELIVERIES } from '../../src/stories/safra/incremental'
import { generateSafra } from '../../src/stories/safra/seed'

const world = generateSafra()
const mission = (id: string) => CHAPTER_5.missions.find((m) => m.id === id)!
const thousands = (n: number) => Math.round(n).toLocaleString('pt-BR')

describe('safra chapter 5', () => {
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

  it('s5-whats-new and s5-new-or-fix: the planted batch, split as the clues say', async () => {
    const [count] = (await attempt('s5-whats-new', mission('s5-whats-new').solution)).result.rows
    expect(Number(count![0])).toBe(world.truth.julyTickets + world.truth.correctedTickets)
    const split = Object.fromEntries((await attempt('s5-new-or-fix', mission('s5-new-or-fix').solution)).result.rows.map((r) => [r[0], Number(r[1])]))
    expect(split).toEqual({ nova: world.truth.julyTickets, correção: world.truth.correctedTickets })
  })

  it('s5-what-changed: every correction lowers the weight, by the total in the clue', async () => {
    const rows = (await attempt('s5-what-changed', mission('s5-what-changed').solution)).result.rows
    expect(rows).toHaveLength(world.truth.correctedTickets)
    for (const r of rows) expect(Number(r[2])).toBeLessThan(Number(r[1]))
    const tons = rows.reduce((s, r) => s + Number(r[1]) - Number(r[2]), 0) / 1000
    expect(Math.round(tons)).toBe(19)
  })

  it('s5-merge: an insert-only load misses the corrections', async () => {
    const insertOnly = MERGE_DELIVERIES.replace(/WHEN MATCHED THEN\s+UPDATE SET[^\n]*\n/, '')
    expect(await passes('s5-merge', insertOnly)).toBe(false)
    const total = (await attempt('s5-merge', mission('s5-merge').solution, 'reference')).verify!.rows.length
    expect(mission('s5-merge').clue.body).toContain(`outras ${thousands(total - world.truth.julyTickets - world.truth.correctedTickets)}`)
  })

  it('s5-advance: forgetting the watermark fails, and the order matters', async () => {
    expect(await passes('s5-advance', MERGE_DELIVERIES)).toBe(false)
    expect(await passes('s5-advance', `BEGIN;\n${ADVANCE_WATERMARK}\n${MERGE_DELIVERIES}\nCOMMIT;`)).toBe(false)
  })

  it('s5-incremental: a merge without watermark or payments is not enough; counts match the clue', async () => {
    expect(await passes('s5-incremental', `BEGIN;\n${MERGE_DELIVERIES}\n${ADVANCE_WATERMARK}\nCOMMIT;`)).toBe(false)
    const [row] = (await attempt('s5-incremental', mission('s5-incremental').solution)).verify!.rows
    const deliveries = Number(String(row![1]).split(' / ')[0])
    const payments = Number(String(row![2]).split(' / ')[0])
    expect(payments).toBe(world.truth.payments + world.truth.julyPayments)
    expect(mission('s5-incremental').clue.body).toContain(`${thousands(deliveries)} entregas, ${thousands(payments)} pagamentos`)
  })
})
