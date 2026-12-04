import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { expectedOf, grade, runOptionsFor } from '../../src/engine/grading'
import { SandboxedRunner } from '../../src/engine/sandbox'
import type { QueryRun } from '../../src/engine/types'
import { CHAPTER_7 } from '../../src/stories/safra/chapter-7'
import { BOARD_REPORT, DUPLICATE_PAYMENTS, RECONCILIATION_VIEW } from '../../src/stories/safra/closing'
import { generateSafra } from '../../src/stories/safra/seed'

const world = generateSafra()
const mission = (id: string) => CHAPTER_7.missions.find((m) => m.id === id)!
const thousands = (n: number) => Math.round(n).toLocaleString('pt-BR')
const brl = (n: number) => `R$ ${n.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
const millions = (n: number) => `R$ ${(n / 1e6).toFixed(1).replace('.', ',')} milhões`

describe('safra chapter 7', () => {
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

  it('s7-recon: the clue quotes every status, and only july is unpaid', async () => {
    const rows = Object.fromEntries((await attempt('s7-recon', mission('s7-recon').solution)).result.rows.map((r) => [r[0], Number(r[1])]))
    const clue = mission('s7-recon').clue.body
    expect(clue).toContain(`${thousands(rows.ok!)} pares batem`)
    expect(clue).toContain(`${rows['sem pagamento']} ainda não foram pagos`)
    expect(clue).toContain(`${rows['pago a mais']} pares pagos a mais e ${rows['pago sem entrega']} pagos sem`)
    expect(rows['pago a menos']).toBeUndefined()
    const months = await runner.run(`select distinct mes from vw_reconciliation where status = 'sem pagamento'`, {
      setup: `${mission('s7-recon').setup}\n${RECONCILIATION_VIEW}`,
    })
    expect(months.ok && months.result.rows).toEqual([['2026-07-01']])
  })

  it('s7-duplicates: six planted pairs, and a seventh without the date window', async () => {
    const rows = (await attempt('s7-duplicates', mission('s7-duplicates').solution)).result.rows
    expect(rows).toHaveLength(world.truth.duplicatePayments)
    const total = rows.reduce((s, r) => s + Math.round(Number(r[3]) * 100), 0) / 100
    expect(total).toBe(world.truth.overpaid)
    expect(mission('s7-duplicates').clue.body).toContain(brl(total))
    expect(await passes('s7-duplicates', DUPLICATE_PAYMENTS.replace(/WHERE db\.full_date[^\n]*$/, ''))).toBe(false)
  })

  it('s7-view: a table instead of a view fails', async () => {
    expect(await passes('s7-view', RECONCILIATION_VIEW.replace('CREATE VIEW', 'CREATE TABLE'))).toBe(false)
  })

  it('s7-matview: a plain view fails, and june soy tops the clue', async () => {
    expect(await passes('s7-matview', BOARD_REPORT.replace('MATERIALIZED VIEW', 'VIEW'))).toBe(false)
    const rows = (await attempt('s7-matview', mission('s7-matview').solution, 'reference')).verify!.rows.filter((r) => r[0] !== 'tipo')
    const top = [...rows].sort((a, b) => Number(String(b[1]).split(' / ')[0]) - Number(String(a[1]).split(' / ')[0]))[0]!
    expect(top[0]).toBe('2026-6 SOJA')
    expect(Number(String(top[1]).split(' / ')[0])).toBeGreaterThan(13_000)
  })

  it('s7-closing: the clue decomposes the gap with the real numbers', async () => {
    const [row] = (await attempt('s7-closing', mission('s7-closing').solution)).result.rows
    const [, , diff, dup, rest] = row!.map(Number)
    expect(dup).toBe(world.truth.overpaid)
    expect(diff! - dup!).toBeCloseTo(rest!, 2)
    const clue = mission('s7-closing').clue.body
    expect(clue).toContain(millions(diff!))
    expect(clue).toContain(millions(rest!))
    expect(clue).toContain(`R$ ${Math.round(dup! / 1000)} mil`)
  })
})
