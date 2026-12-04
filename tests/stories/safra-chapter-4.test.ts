import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { expectedOf, grade, runOptionsFor } from '../../src/engine/grading'
import { SandboxedRunner } from '../../src/engine/sandbox'
import type { QueryRun } from '../../src/engine/types'
import { CHAPTER_4 } from '../../src/stories/safra/chapter-4'
import { generateSafra } from '../../src/stories/safra/seed'
import { LOAD_DIM_PRODUCER, LOAD_FACT_PAYMENT, LOAD_SQL } from '../../src/stories/safra/warehouse'

const world = generateSafra()
const mission = (id: string) => CHAPTER_4.missions.find((m) => m.id === id)!
const thousands = (n: number) => Math.round(n).toLocaleString('pt-BR')

describe('safra chapter 4', () => {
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

  it('s4-producers: loading without dedup fails on the unique document', async () => {
    const plain = LOAD_DIM_PRODUCER.replace('DISTINCT ON (document) ', '').replace('ORDER BY document, registered_at', '')
    const out = await runner.run(plain, runOptionsFor(mission('s4-producers'), 'attempt'))
    expect(out.ok).toBe(false)
    expect(!out.ok && out.error.message).toMatch(/duplicate key|unique/i)
    const verify = (await attempt('s4-producers', mission('s4-producers').solution, 'reference')).verify!
    expect(verify.rows).toHaveLength(120)
  })

  it('s4-contracts: every contract finds its producer', async () => {
    const verify = (await attempt('s4-contracts', mission('s4-contracts').solution, 'reference')).verify!
    expect(verify.rows).toHaveLength(world.truth.contracts)
  })

  it('s4-dedup: the clue matches what the copies weighed', async () => {
    const [row] = (await attempt('s4-dedup', mission('s4-dedup').solution)).result.rows
    expect(Number(row![0])).toBe(world.truth.tickets - world.truth.resentTickets)
    const all = await runner.run('select sum(net_kg) from stg_scale_tickets', { setup: mission('s4-dedup').setup })
    const copies = (Number(all.ok && all.result.rows[0]![0]) - Number(row![1])) / 1000
    expect(copies).toBeGreaterThan(1300)
    expect(copies).toBeLessThan(1400)
    expect(mission('s4-dedup').clue.body).toContain(`${thousands(Number(row![0]))} pesagens`)
  })

  it('s4-quarantine: the clue matches each reason, and quarantine plus facts cover every ticket', async () => {
    const rows = Object.fromEntries((await attempt('s4-quarantine', mission('s4-quarantine').solution, 'reference')).verify!.rows.map((r) => [r[0], r]))
    const none = Number(rows['sem contrato']![1])
    const unknown = Number(rows['contrato inexistente']![1])
    const clue = mission('s4-quarantine').clue.body
    expect(clue).toContain(`${none} pesagens sem contrato e ${unknown} com contrato inexistente`)
    expect(clue).toContain(`${none + unknown} cargas`)
    const facts = (await attempt('s4-facts', mission('s4-facts').solution, 'reference')).verify!.rows.length
    expect(facts + none + unknown).toBe(world.truth.tickets - world.truth.resentTickets)
    expect(mission('s4-facts').clue.body).toContain(`${thousands(facts)} entregas`)
  })

  it('s4-rerun: a plain insert fails on the second run', async () => {
    expect(await passes('s4-rerun', LOAD_FACT_PAYMENT)).toBe(false)
    expect(await passes('s4-rerun', `${LOAD_FACT_PAYMENT.replace(/;$/, '')}\nWHERE NOT EXISTS (SELECT 1 FROM fact_payment f WHERE f.payment_id = p.payment_id);`)).toBe(true)
  })

  it('s4-full-load: the plain load fails twice, and the clue counts are right', async () => {
    expect(await passes('s4-full-load', LOAD_SQL)).toBe(false)
    const [row] = (await attempt('s4-full-load', mission('s4-full-load').solution)).verify!.rows
    const clue = mission('s4-full-load').clue.body
    expect(clue).toContain(`${row![0]} dias, ${row![1]} produtores, ${row![2]} contratos`)
    expect(clue).toContain(`${thousands(Number(String(row![3]).split(' / ')[0]))} entregas e ${thousands(Number(String(row![4]).split(' / ')[0]))} pagamentos`)
  })
})
