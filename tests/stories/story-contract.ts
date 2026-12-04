import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { expectedOf, grade, runOptionsFor } from '../../src/engine/grading'
import { SandboxedRunner } from '../../src/engine/sandbox'
import type { QueryRun, Story, TableDoc } from '../../src/engine/types'

const KEYS_SQL = `
  select c.conrelid::regclass::text || '.' || a.attname || case c.contype when 'p' then ' PK' else ' -> ' || c.confrelid::regclass::text || '.' || fa.attname end
  from pg_constraint c
  join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
  left join pg_attribute fa on fa.attrelid = c.confrelid and fa.attnum = c.confkey[1]
  where c.contype in ('p', 'f') and c.connamespace = 'public'::regnamespace`

const COLUMNS_SQL = "select table_name || '.' || column_name from information_schema.columns where table_schema = 'public'"

function documentedKeys(tables: TableDoc[]): string[] {
  return tables.flatMap((t) =>
    t.columns.flatMap((c) => [
      ...(c.primaryKey ? [`${t.name}.${c.name} PK`] : []),
      ...(c.references ? [`${t.name}.${c.name} -> ${c.references}`] : []),
    ]),
  )
}

/**
 * Rules every story must follow, whatever it is about: its seed is
 * deterministic and documented, and every mission is solvable by its
 * solution and by its last hint, and not by an empty attempt.
 */
export function describeStoryContract(story: Story): void {
  describe(`story contract: ${story.id}`, () => {
    let runner: SandboxedRunner
    const seed = story.seedSql()
    const missions = story.chapters.flatMap((c) => c.missions)

    beforeAll(async () => {
      const db = new PGlite()
      await db.exec(seed)
      runner = new SandboxedRunner(db)
    })

    it('generates the same data every time', () => {
      expect(story.seedSql()).toBe(seed)
    })

    it('documents every table and column that exists', async () => {
      const out = await runner.run(
        "select table_name, column_name from information_schema.columns where table_schema = 'public' order by table_name, ordinal_position",
      )
      if (!out.ok) throw new Error(out.error.message)
      const actual = out.result.rows.map(([t, c]) => `${t}.${c}`).sort()
      const documented = story.schema.flatMap((t) => t.columns.map((c) => `${t.name}.${c.name}`)).sort()
      expect(documented).toEqual(actual)
    })

    it('documents the primary and foreign keys that exist', async () => {
      const out = await runner.run(KEYS_SQL)
      if (!out.ok) throw new Error(out.error.message)
      expect(documentedKeys(story.schema).sort()).toEqual(out.result.rows.map((r) => String(r[0])).sort())
    })

    it('documents the extra tables of each mission as they exist after its setup', async () => {
      for (const m of missions.filter((x) => x.tables?.length)) {
        const out = await runner.run(COLUMNS_SQL, { setup: m.setup })
        if (!out.ok) throw new Error(`${m.id}: ${out.error.message}`)
        const actual = new Set(out.result.rows.map((r) => String(r[0])))
        for (const t of m.tables!) for (const c of t.columns) expect(actual.has(`${t.name}.${c.name}`), `${m.id}: ${t.name}.${c.name}`).toBe(true)
      }
    })

    it('uses unique mission ids and known characters', () => {
      const ids = missions.map((m) => m.id)
      expect(new Set(ids).size).toBe(ids.length)
      const characters = new Set(story.characters.map((c) => c.id))
      const speakers = story.chapters.flatMap((c) => [...c.epilogue, ...c.missions.flatMap((m) => m.briefing)]).map((l) => l.from)
      for (const s of speakers) expect(characters.has(s), s).toBe(true)
    })

    describe.each(missions.map((m) => [m.id, m] as const))('mission %s', (_, m) => {
      const attempt = async (sql: string, purpose: 'reference' | 'attempt' = 'attempt'): Promise<QueryRun> => {
        const out = await runner.run(sql, runOptionsFor(m, purpose))
        if (!out.ok) throw new Error(`${out.error.message}\n${sql}`)
        return out
      }

      it('has a solution that runs, shows something and passes its own check', async () => {
        const reference = await attempt(m.solution, 'reference')
        const expected = expectedOf(m, reference)
        expect(expected?.rows.length).toBeGreaterThan(0)
        expect(grade(m, expected, reference).correct).toBe(true)
      })

      it('has three hints, or none on boss missions', () => {
        if (m.boss) expect(m.hints).toHaveLength(0)
        else expect(m.hints).toHaveLength(3)
      })

      it('ends its last hint with a query that passes', async () => {
        if (m.boss) return
        const expected = expectedOf(m, await attempt(m.solution, 'reference'))
        const fromHint = await attempt(m.hints[m.hints.length - 1]!)
        expect(grade(m, expected, fromHint).correct).toBe(true)
      })

      it('does not pass with an empty-handed attempt', async () => {
        const expected = expectedOf(m, await attempt(m.solution, 'reference'))
        expect(grade(m, expected, await attempt('SELECT 1 WHERE false')).correct).toBe(false)
      })
    })
  })
}
