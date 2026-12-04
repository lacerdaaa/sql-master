import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { expectedOf, grade, runOptionsFor } from '../../src/engine/grading'
import { SandboxedRunner } from '../../src/engine/sandbox'
import type { QueryRun } from '../../src/engine/types'
import { CHAPTER_3 } from '../../src/stories/safra/chapter-3'
import { STAGING_SQL } from '../../src/stories/safra/cleaning'
import { generateSafra } from '../../src/stories/safra/seed'
import { DIM_CONTRACT, DIM_PRODUCER, FACT_DELIVERY, LOAD_SQL, MODEL_DOCS, MODEL_SQL } from '../../src/stories/safra/warehouse'

const world = generateSafra()
const mission = (id: string) => CHAPTER_3.missions.find((m) => m.id === id)!
const thousands = (n: number) => Math.round(n).toLocaleString('pt-BR')

describe('safra chapter 3', () => {
  let runner: SandboxedRunner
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
  const loaded = async (sql: string) => {
    const out = await runner.run(sql, { setup: `${STAGING_SQL}\n${MODEL_SQL}\n${LOAD_SQL}` })
    if (!out.ok) throw new Error(out.error.message)
    return out.result.rows
  }

  beforeAll(async () => {
    const db = new PGlite()
    await db.exec(world.sql)
    runner = new SandboxedRunner(db)
  })

  it('s3-grain and s3-business-key: the clues quote the real counts', async () => {
    const [grain] = (await attempt('s3-grain', mission('s3-grain').solution)).result.rows
    expect(mission('s3-grain').clue.body).toContain(`${thousands(Number(grain![0]))} linhas, ${thousands(Number(grain![1]))} tickets`)
    expect(Number(grain![0]) - Number(grain![1])).toBe(world.truth.resentTickets)
    const [keys] = (await attempt('s3-business-key', mission('s3-business-key').solution)).result.rows
    expect(mission('s3-business-key').clue.body).toContain(`${keys![1]} códigos, mas só ${keys![2]} documentos`)
  })

  it('s3-dim-producer: no unique document or no surrogate key fails', async () => {
    expect(await passes('s3-dim-producer', DIM_PRODUCER.replace('NOT NULL UNIQUE', 'NOT NULL'))).toBe(false)
    expect(await passes('s3-dim-producer', DIM_PRODUCER.replace('producer_sk serial PRIMARY KEY,\n  document text NOT NULL UNIQUE', 'document text PRIMARY KEY'))).toBe(false)
    const reordered = `CREATE TABLE dim_producer (document text UNIQUE NOT NULL, name text NOT NULL, producer_sk serial PRIMARY KEY,
      state text NOT NULL, document_type text NOT NULL, city text)`
    expect(await passes('s3-dim-producer', reordered)).toBe(true)
  })

  it('s3-dim-contract: a foreign key to the business key fails', async () => {
    expect(await passes('s3-dim-contract', DIM_CONTRACT.replace('producer_sk integer NOT NULL REFERENCES dim_producer (producer_sk)', 'producer_sk integer NOT NULL'))).toBe(false)
  })

  it('s3-dim-date: covers the clue range, with ISO weekdays', async () => {
    const rows = await loaded("select count(*), min(full_date), max(full_date), min(weekday), max(weekday), (select weekday from dim_date where full_date = '2026-07-06') from dim_date")
    expect(rows[0]).toEqual(['334', '2025-09-01', '2026-07-31', 1, 7, 1])
    expect(mission('s3-dim-date').clue.body).toContain('334 dias')
    expect(await passes('s3-dim-date', mission('s3-dim-date').solution.replace('ISODOW', 'DOW'))).toBe(false)
  })

  it('s3-fact-delivery: forgetting the check or a foreign key fails', async () => {
    expect(await passes('s3-fact-delivery', FACT_DELIVERY.replace(' CHECK (net_kg > 0)', ''))).toBe(false)
    expect(await passes('s3-fact-delivery', FACT_DELIVERY.replace(' REFERENCES dim_date (date_sk)', ''))).toBe(false)
  })

  it('s3-read-diagram: the top delivery matches the clue', async () => {
    const rows = (await attempt('s3-read-diagram', mission('s3-read-diagram').solution)).result.rows
    const top = [...rows].sort((a, b) => Number(b[2]) - Number(a[2]))[0]!
    expect([top[0], top[1]]).toEqual(['MS', 'SOJA'])
    expect(Number(top[2])).toBeGreaterThan(14_000_000)
    expect(Number(top[2])).toBeLessThan(15_000_000)
  })

  it('s3-model: the clue counts keys right, and a missing table fails', async () => {
    const docs = Object.values(MODEL_DOCS)
    const fks = docs.flatMap((t) => t.columns.filter((c) => c.references)).length
    expect(fks).toBe(5)
    expect(mission('s3-model').clue.body).toContain('cinco chaves estrangeiras')
    expect(await passes('s3-model', MODEL_SQL.replace(/CREATE TABLE fact_payment[\s\S]*$/, ''))).toBe(false)
  })

  it('the loaded model keeps every delivery that has a known contract, once', async () => {
    const [row] = await loaded('select (select count(*) from fact_delivery), (select count(distinct ticket_id) from stg_scale_tickets where contract_number in (select contract_number from dim_contract))')
    expect(row![0]).toBe(row![1])
  })
})
