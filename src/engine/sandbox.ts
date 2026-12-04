import type { PGlite } from '@electric-sql/pglite'
import { findForbiddenStatement } from './sql-guard'
import type { QueryOutcome, SqlRunner, SqlValue } from './types'

/** Postgres type ids whose text form is kept as-is instead of parsed into JS values. */
export const RAW_TEXT_TYPES = [
  1082, // date
  1083, // time
  1114, // timestamp
  1184, // timestamptz
  1186, // interval
  1700, // numeric
  20, // int8
]

/** Parser map for PGlite so dates, timestamps and numerics display exactly like psql. */
export const rawTextParsers: Record<number, (value: string) => string> = Object.fromEntries(
  RAW_TEXT_TYPES.map((id) => [id, (value: string) => value]),
)

/**
 * Runs player SQL inside a transaction that is always rolled back,
 * so the story database never changes between attempts.
 */
export class SandboxedRunner implements SqlRunner {
  constructor(private readonly db: PGlite) {}

  async run(sql: string): Promise<QueryOutcome> {
    if (!sql.trim()) {
      return { ok: false, error: { message: 'A consulta está vazia.' } }
    }

    const forbidden = findForbiddenStatement(sql)
    if (forbidden) {
      return {
        ok: false,
        error: {
          message: `${forbidden} não é permitido aqui: cada consulta já roda numa transação descartável.`,
        },
      }
    }

    const started = performance.now()
    await this.db.exec('BEGIN')
    try {
      // Array rows keep duplicated column names (a.id, b.id) apart.
      const results = await this.db.exec(sql, { rowMode: 'array', parsers: rawTextParsers })
      const durationMs = performance.now() - started
      // Show the last statement that returned columns, falling back to the last statement.
      const shown = [...results].reverse().find((r) => r.fields.length > 0) ?? results[results.length - 1]
      if (!shown) {
        return { ok: true, result: { columns: [], rows: [], command: 'EMPTY', durationMs } }
      }
      const columns = shown.fields.map((f) => ({ name: f.name, dataTypeId: f.dataTypeID }))
      const rows = shown.rows.map((row) => (row as SqlValue[]).map((v) => v ?? null))
      return {
        ok: true,
        result: { columns, rows, command: (shown as { command?: string }).command ?? 'SELECT', durationMs },
      }
    } catch (err) {
      const e = err as { message?: string; code?: string; position?: string | number }
      return {
        ok: false,
        error: {
          message: e.message ?? String(err),
          code: e.code,
          position: e.position === undefined ? undefined : Number(e.position),
        },
      }
    } finally {
      await this.db.exec('ROLLBACK')
    }
  }
}
