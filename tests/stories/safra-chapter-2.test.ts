import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { expectedOf, grade, runOptionsFor } from '../../src/engine/grading'
import { SandboxedRunner } from '../../src/engine/sandbox'
import type { QueryResult, QueryRun } from '../../src/engine/types'
import { CHAPTER_2 } from '../../src/stories/safra/chapter-2'
import { STAGING_SQL, STG_PRODUCERS, STG_SCALE_TICKETS, STG_CONTRACTS } from '../../src/stories/safra/cleaning'
import { generateSafra } from '../../src/stories/safra/seed'

const world = generateSafra()
const mission = (id: string) => CHAPTER_2.missions.find((m) => m.id === id)!
const thousands = (n: number) => Math.round(n).toLocaleString('pt-BR')

describe('safra chapter 2', () => {
  let runner: SandboxedRunner
  const run = async (sql: string): Promise<QueryResult> => {
    const out = await runner.run(sql)
    if (!out.ok) throw new Error(`${out.error.message}\n${sql}`)
    return out.result
  }
  const attempt = async (id: string, sql: string, purpose: 'reference' | 'attempt' = 'attempt'): Promise<QueryRun> => {
    const out = await runner.run(sql, runOptionsFor(mission(id), purpose))
    if (!out.ok) throw new Error(`${out.error.message}\n${sql}`)
    return out
  }
  const passes = async (id: string, sql: string) => {
    const m = mission(id)
    const expected = expectedOf(m, await attempt(id, m.solution, 'reference'))
    return grade(m, expected, await attempt(id, sql)).correct
  }
  const staged = async (sql: string) => run(`${STAGING_SQL}\n${sql}`)

  beforeAll(async () => {
    const db = new PGlite()
    await db.exec(world.sql)
    runner = new SandboxedRunner(db)
  })

  it('s2-dates: every date converts, within the range in the clue', async () => {
    const [row] = (await staged('select count(*) filter (where signed_at is null), min(signed_at), max(signed_at) from stg_contracts')).rows
    expect(row).toEqual(['0', '2025-09-02', '2026-03-31'])
    expect(mission('s2-dates').clue.body).toContain('2 de setembro de 2025 e 31 de março de 2026')
  })

  it('s2-numbers: the contracted volume in the clue, and a naive cast fails', async () => {
    const [row] = (await staged('select sum(volume_tons), count(*) filter (where volume_tons is null or price_per_bag is null) from stg_contracts')).rows
    expect(mission('s2-numbers').clue.body).toContain(`${thousands(Number(row![0]))} toneladas`)
    expect(row![1]).toBe('0')
    expect((await runner.run('select volume_tons::numeric from raw_contracts')).ok).toBe(false)
  })

  it('s2-rules: spellings and contracts per product match the clue', async () => {
    const spellings = await run('select count(distinct commodity) from raw_contracts')
    const clue = mission('s2-rules').clue.body
    expect(Number(spellings.rows[0]![0])).toBe(13)
    expect(clue).toContain('Treze grafias')
    const rows = (await staged('select commodity, count(*) from stg_contracts group by 1 order by 2 desc')).rows
    expect(rows.map((r) => r[0])).toEqual(['SOJA', 'MILHO', 'TRIGO'])
    const [soja, milho, trigo] = rows.map((r) => r[1])
    expect(clue).toContain(`${soja} contratos de soja, ${milho} de milho e ${trigo} de trigo`)
  })

  it('s2-stg-contracts: wrong types or skipped rules fail', async () => {
    expect(await passes('s2-stg-contracts', STG_CONTRACTS.replace(/CASE WHEN signed_at[\s\S]*?END AS signed_at/, 'signed_at'))).toBe(false)
    expect(await passes('s2-stg-contracts', STG_CONTRACTS.replace('LOWER(TRIM(status))', 'status'))).toBe(false)
  })

  it('s2-stg-producers: skipping INITCAP or the state mapping fails; the clue counts hold', async () => {
    expect(await passes('s2-stg-producers', STG_PRODUCERS.replace('INITCAP(', '(')))
      .toBe(false)
    expect(await passes('s2-stg-producers', STG_PRODUCERS.replace(/CASE TRIM\(state\)[\s\S]*?END AS state/, 'UPPER(TRIM(state)) AS state'))).toBe(false)
    const rows = Object.fromEntries((await staged('select document_type, count(*) from stg_producers group by 1')).rows)
    const clue = mission('s2-stg-producers').clue.body
    expect(clue).toContain(`${rows.CPF} produtores com CPF`)
    expect(clue).toContain(`${rows.CNPJ} com CNPJ`)
  })

  it('s2-keys: canonical keys split into the three groups of the clue', async () => {
    const [row] = (
      await staged(`select count(*) filter (where contract_number in (select contract_number from stg_contracts)),
        count(*) filter (where contract_number is null),
        count(*) filter (where contract_number is not null and contract_number not in (select contract_number from stg_contracts))
      from stg_scale_tickets`)
    ).rows
    const [matched, empty, unknown] = row!.map(Number)
    const clue = mission('s2-keys').clue.body
    expect(clue).toContain(`${thousands(matched!)} pesagens`)
    expect(clue).toContain(`${empty} ficaram sem chave`)
    expect(clue).toContain(`${unknown} têm uma chave`)
  })

  it('s2-stg-tickets: timestamps with time zone fail; the delivered tons match the clue', async () => {
    expect(await passes('s2-stg-tickets', STG_SCALE_TICKETS.replaceAll(")::timestamp WHEN", ") WHEN").replace(")::timestamp END", ") END"))).toBe(false)
    const [row] = (await staged('select sum(net_kg), count(*) filter (where weighed_at is null or net_kg is null) from stg_scale_tickets')).rows
    expect(mission('s2-stg-tickets').clue.body).toContain(`${thousands(Number(row![0]) / 1000)} toneladas`)
    expect(row![1]).toBe('0')
  })

  it('s2-stg-payments: the total paid matches the clue', async () => {
    const [row] = (await staged('select sum(amount), count(*) filter (where contract_number is null or paid_at is null) from stg_payments')).rows
    const millions = (Number(row![0]) / 1e6).toFixed(2).replace('.', ',')
    expect(mission('s2-stg-payments').clue.body).toContain(`R$ ${millions} milhões`)
    expect(row![1]).toBe('0')
  })
})
