import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { SandboxedRunner } from '../../src/engine/sandbox'
import type { QueryResult } from '../../src/engine/types'
import { SAFRA } from '../../src/stories/safra'
import { CHAPTER_1 } from '../../src/stories/safra/chapter-1'
import { generateSafra } from '../../src/stories/safra/seed'
import { describeStoryContract } from './story-contract'

describeStoryContract(SAFRA)

const world = generateSafra()
const mission = (id: string) => CHAPTER_1.missions.find((m) => m.id === id)!
const thousands = (n: number | string) => Number(n).toLocaleString('pt-BR')

describe('safra chapter 1', () => {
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

  it('s1-counts: the clue quotes every table size', async () => {
    const rows = (await run(mission('s1-counts').solution)).rows
    expect(rows.map((r) => Number(r[1]))).toEqual([
      world.truth.producers,
      world.truth.contracts,
      world.truth.tickets,
      world.truth.payments,
    ])
    for (const r of rows) expect(mission('s1-counts').clue.body).toContain(thousands(r[1] as string))
  })

  it('s1-blanks: null and blank are told apart, and the clue adds them up', async () => {
    const [row] = (await run(mission('s1-blanks').solution)).rows
    const [nulls, blanks] = row!.map(Number)
    const clue = mission('s1-blanks').clue.body
    expect(clue).toContain(`${nulls} pesagens`)
    expect(clue).toContain(`${blanks} com o campo`)
    expect(clue).toContain(`${nulls! + blanks!} cargas`)
  })

  it('s1-spellings: upper and trim leave two composite names behind', async () => {
    const groups = (await run(mission('s1-spellings').solution)).rows.map((r) => r[0]).sort()
    expect(groups).toEqual(['MILHO', 'MILHO GRÃO', 'SOJA', 'SOJA EM GRÃO', 'TRIGO'])
  })

  it('s1-twins: the planted duplicates, each with a recent second code', async () => {
    const rows = (await run(mission('s1-twins').solution)).rows
    expect(rows).toHaveLength(world.truth.duplicateDocuments)
    for (const r of rows) expect(Number(String(r[3]).slice(1))).toBeGreaterThan(120)
  })

  it('s1-dates: the clue matches the planted formats', async () => {
    const rows = Object.fromEntries((await run(mission('s1-dates').solution)).rows.map((r) => [r[0], Number(r[1])]))
    const { iso, br, other } = world.truth.signedAtFormats
    expect(rows).toEqual({ ISO: iso, BR: br, outro: other })
    const clue = mission('s1-dates').clue.body
    for (const n of [iso, br, other, br + other]) expect(clue).toContain(String(n))
  })

  it('s1-numbers: invalid volumes match the planted ones', async () => {
    const [row] = (await run(mission('s1-numbers').solution)).rows
    expect(Number(row![1])).toBe(world.truth.volumeNotPlainNumber)
    expect(mission('s1-numbers').clue.body).toContain(`${world.truth.volumeNotPlainNumber} dos 300`)
  })

  it('s1-numbers: invalid volumes really break a cast, valid ones do not', async () => {
    const valid = await runner.run("select sum(volume_tons::numeric) from raw_contracts where volume_tons ~ '^\\d+(\\.\\d+)?$'")
    expect(valid.ok).toBe(true)
    const all = await runner.run('select sum(volume_tons::numeric) from raw_contracts')
    expect(all.ok).toBe(false)
  })

  it('s1-orphans: the clue matches exact and normalized orphans', async () => {
    const [row] = (await run(mission('s1-orphans').solution)).rows
    const [exact, normalized] = row!.map(Number)
    const clue = mission('s1-orphans').clue.body
    expect(clue).toContain(`${exact} pesagens`)
    expect(clue).toContain(`${exact! - normalized!} delas`)
    expect(clue).toContain(`outras ${normalized}`)
  })

  it('s1-report: four checks, matching the planted problems', async () => {
    const rows = Object.fromEntries((await run(mission('s1-report').solution)).rows.map((r) => [r[0], Number(r[1])]))
    expect(rows).toEqual({
      'documentos duplicados': world.truth.duplicateDocuments,
      'tickets reenviados': world.truth.resentTickets,
      'datas fora do padrão': world.truth.signedAtFormats.br + world.truth.signedAtFormats.other,
      'volumes inválidos': world.truth.volumeNotPlainNumber,
    })
  })
})
