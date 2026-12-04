import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { checkResult } from '../../src/engine/checker'
import { SandboxedRunner } from '../../src/engine/sandbox'
import type { QueryResult } from '../../src/engine/types'
import { CHAPTER_3 } from '../../src/stories/jacaranda-bank/chapter-3'
import { EMPLOYEES, FRAUD_NIGHTS_TOTAL, generateWorld, INSIDER_EMPLOYEE_ID } from '../../src/stories/jacaranda-bank/seed'

const world = generateWorld()
const mission = (id: string) => CHAPTER_3.missions.find((m) => m.id === id)!

describe('jacaranda chapter 3', () => {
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

  it('j3-owners: six owners who became customers one per day, 1–6 november', async () => {
    const rows = (await run(mission('j3-owners').solution)).rows
    const days = rows.map((r) => String(r[2]).slice(0, 10)).sort()
    expect(days).toEqual(['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'])
  })

  it('j3-victims: forty different victims, customers since 2019', async () => {
    const rows = (await run(mission('j3-victims').solution)).rows
    expect(rows).toHaveLength(FRAUD_NIGHTS_TOTAL)
    expect(new Set(rows.map((r) => r[0])).size).toBe(FRAUD_NIGHTS_TOTAL)
    const since = await run(`
      select min(c.created_at) from transactions t join accounts a on a.id = t.account_id
      join customers c on c.id = a.customer_id where t.kind = 'pix_out' and t.device_id is null`)
    expect(String(since.rows[0]![0]).startsWith('2019')).toBe(true)
  })

  it('j3-phone: all six mules share one android', async () => {
    const rows = (await run(mission('j3-phone').solution)).rows
    expect(rows).toHaveLength(6)
    expect(new Set(rows.map((r) => r[1])).size).toBe(1)
    expect(new Set(rows.map((r) => r[2]))).toEqual(new Set(['android']))
  })

  it('j3-intermediates: opened on the dates the clue names', async () => {
    const rows = (await run(mission('j3-intermediates').solution)).rows
    const clue = mission('j3-intermediates').clue.body
    for (const [id, name, opened] of rows) {
      expect(clue).toContain(String(name))
      expect(clue).toContain(`a ${id}`)
      const day = Number(String(opened).slice(8, 10))
      expect(String(opened).slice(0, 7)).toBe('2026-10')
      expect(clue).toContain(`${day} de outubro`)
    }
  })

  it('j3-night-shift: only the insider works at night, with the count in the clue', async () => {
    const rows = (await run(mission('j3-night-shift').solution)).rows
    expect(rows).toHaveLength(EMPLOYEES.length)
    const busy = rows.filter((r) => Number(r[1]) > 0)
    const insider = EMPLOYEES.find((e) => e[0] === INSIDER_EMPLOYEE_ID)![1]
    expect(busy.map((r) => r[0])).toEqual([insider])
    expect(mission('j3-night-shift').clue.body).toContain(`Um com ${Number(busy[0]![1])}`)
  })

  it('j3-night-shift: filtering in WHERE or counting * is graded as wrong', async () => {
    const expected = await run(mission('j3-night-shift').solution)
    const inWhere = await run(
      'select e.full_name, count(l.id) from employees e left join access_logs l on l.employee_id = e.id where extract(hour from l.accessed_at) < 6 group by e.id, e.full_name',
    )
    const countStar = await run(
      'select e.full_name, count(*) from employees e left join access_logs l on l.employee_id = e.id and extract(hour from l.accessed_at) < 6 group by e.id, e.full_name',
    )
    expect(checkResult(expected, inWhere, {}).correct).toBe(false)
    expect(checkResult(expected, countStar, {}).correct).toBe(false)
  })

  it('j3-alert-rule: catches exactly the six mules', async () => {
    const rows = (await run(mission('j3-alert-rule').solution)).rows.map((r) => r[0] as number).sort((a, b) => a - b)
    expect(rows).toEqual(world.truth.muleAccountIds)
  })

  it('j3-end-of-pipe: both intermediates pay Renata, matching the total in the clue', async () => {
    const rows = (await run(mission('j3-end-of-pipe').solution)).rows
    expect(new Set(rows.map((r) => r[1]))).toEqual(new Set(['Renata Toledo Brandão']))
    const total = rows.reduce((s, r) => s + Number(r[3]), 0).toFixed(2)
    const formatted = Number(total).toLocaleString('pt-BR', { minimumFractionDigits: 2 })
    expect(mission('j3-end-of-pipe').clue.body).toContain(`R$ ${formatted}`)
  })

  it('only the final account owner shares the insider surname', async () => {
    const res = await run("select count(*) from customers where full_name ilike '%toledo%'")
    expect(Number(res.rows[0]![0])).toBe(1)
  })
})
