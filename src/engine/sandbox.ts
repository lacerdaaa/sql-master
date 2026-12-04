import type { PGlite, Results } from '@electric-sql/pglite'
import { findForbiddenStatement, stripCommentsAndLiterals } from './sql-guard'
import { classifyStatement, splitStatements } from './statements'
import type { QueryError, QueryOutcome, QueryResult, RunOptions, SqlRunner, SqlValue, StatementLog } from './types'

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

const USER_TX = 'sqlmaster_user_tx'
const STATEMENT = 'sqlmaster_statement'

class StatementError extends Error {
  constructor(
    readonly cause: unknown,
    readonly index: number,
    readonly total: number,
    readonly pass: number,
  ) {
    super('statement failed')
  }
}

class SetupError extends Error {
  constructor(readonly cause: unknown) {
    super('setup failed')
  }
}

function toQueryResult(r: Results, durationMs: number): QueryResult {
  return {
    columns: r.fields.map((f) => ({ name: f.name, dataTypeId: f.dataTypeID })),
    rows: r.rows.map((row) => (row as SqlValue[]).map((v) => v ?? null)),
    command: (r as { command?: string }).command ?? 'SELECT',
    durationMs,
  }
}

function toQueryError(err: unknown): QueryError {
  const e = err as { message?: string; code?: string; position?: string | number }
  return {
    message: e.message ?? String(err),
    code: e.code,
    position: e.position === undefined ? undefined : Number(e.position),
  }
}

/**
 * Runs player scripts inside a transaction that is always rolled back, so the
 * story database never changes between attempts.
 *
 * Inside that outer transaction the player's own BEGIN/COMMIT/ROLLBACK are
 * emulated with savepoints, and every statement outside a player transaction
 * gets its own savepoint, like autocommit: a failing statement is undone and
 * the script stops there.
 */
export class SandboxedRunner implements SqlRunner {
  constructor(private readonly db: PGlite) {}

  async run(sql: string, options: RunOptions = {}): Promise<QueryOutcome> {
    const statements = splitStatements(sql)
    if (statements.length === 0) {
      return { ok: false, error: { message: 'A consulta está vazia.' }, log: [] }
    }

    if (options.setup && splitStatements(options.setup).some((st) => classifyStatement(st) !== 'other')) {
      return {
        ok: false,
        error: { message: 'A preparação da missão não pode controlar transações (BEGIN, COMMIT, ROLLBACK).' },
        log: [],
      }
    }

    const forbidden = findForbiddenStatement(sql)
    if (forbidden) {
      return {
        ok: false,
        error: { message: `${forbidden} não é permitido aqui.` },
        log: [],
      }
    }

    const log: StatementLog[] = []
    const notices: string[] = []
    let shown: QueryResult | null = null
    let inUserTx = false
    const started = performance.now()
    const exec = (text: string) => this.db.exec(text, { rowMode: 'array', parsers: rawTextParsers })

    await this.db.exec('BEGIN')
    try {
      if (options.setup) {
        try {
          await exec(options.setup)
        } catch (err) {
          throw new SetupError(err)
        }
      }

      const passes = options.runTwice ? 2 : 1
      for (let pass = 1; pass <= passes; pass++) {
        for (const [index, statement] of statements.entries()) {
          const kind = classifyStatement(statement)
          if (kind === 'begin') {
            if (inUserTx) notices.push('Já havia uma transação aberta; o BEGIN extra foi ignorado.')
            else await exec(`SAVEPOINT ${USER_TX}`)
            inUserTx = true
            log.push({ command: 'BEGIN' })
            continue
          }
          if (kind === 'commit') {
            if (inUserTx) await exec(`RELEASE SAVEPOINT ${USER_TX}`)
            else notices.push('COMMIT sem transação aberta: nada a confirmar.')
            inUserTx = false
            log.push({ command: 'COMMIT' })
            continue
          }
          if (kind === 'rollback') {
            if (inUserTx) await exec(`ROLLBACK TO SAVEPOINT ${USER_TX}; RELEASE SAVEPOINT ${USER_TX}`)
            else notices.push('ROLLBACK sem transação aberta: nada a desfazer.')
            inUserTx = false
            log.push({ command: 'ROLLBACK' })
            continue
          }

          const stepStarted = performance.now()
          let results: Results[]
          try {
            if (inUserTx) {
              results = await exec(statement)
            } else {
              await exec(`SAVEPOINT ${STATEMENT}`)
              results = await exec(statement)
              await exec(`RELEASE SAVEPOINT ${STATEMENT}`)
            }
          } catch (err) {
            throw new StatementError(err, index, statements.length, pass)
          }
          const last = results[results.length - 1]
          if (!last) continue
          const result = toQueryResult(last, performance.now() - stepStarted)
          // Statements without columns are named by their first keyword:
          // PGlite tags CREATE TABLE … AS as SELECT.
          if (result.columns.length === 0) {
            const keyword = /^[a-z]+/i.exec(stripCommentsAndLiterals(statement).trim())?.[0]
            if (keyword) result.command = keyword.toUpperCase()
          }
          log.push({ command: result.command, rows: last.affectedRows ?? result.rows.length })
          if (pass === passes && (result.columns.length > 0 || !shown || shown.columns.length === 0)) shown = result
        }

        if (inUserTx) {
          await exec(`ROLLBACK TO SAVEPOINT ${USER_TX}`)
          inUserTx = false
          notices.push('A transação ficou aberta sem COMMIT e foi descartada, como acontece quando a sessão fecha.')
        }
        if (pass < passes) log.push({ command: '— 2ª execução —' })
      }

      let verify: QueryResult | undefined
      if (options.verify) {
        const verifyStarted = performance.now()
        await exec(`SAVEPOINT ${STATEMENT}`)
        try {
          const results = await exec(options.verify)
          const last = results[results.length - 1]
          if (last) verify = toQueryResult(last, performance.now() - verifyStarted)
          await exec(`RELEASE SAVEPOINT ${STATEMENT}`)
        } catch (err) {
          await exec(`ROLLBACK TO SAVEPOINT ${STATEMENT}`)
          notices.push(`A conferência da missão não conseguiu rodar depois do seu script: ${toQueryError(err).message}`)
        }
      }

      const result = shown ?? { columns: [], rows: [], command: 'EMPTY', durationMs: 0 }
      return { ok: true, result: { ...result, durationMs: performance.now() - started }, log, notices, verify }
    } catch (err) {
      if (err instanceof SetupError) {
        const error = toQueryError(err.cause)
        error.message = `A preparação da missão falhou: ${error.message}`
        return { ok: false, error, log }
      }
      if (err instanceof StatementError) {
        const error = toQueryError(err.cause)
        if (err.total > 1) error.message = `Comando ${err.index + 1} de ${err.total}: ${error.message}`
        if (err.pass > 1) error.message = `Na segunda execução do script. ${error.message} Um script de carga precisa poder rodar de novo sem quebrar.`
        if (inUserTx) error.message += ' A transação aberta foi desfeita.'
        return { ok: false, error, log }
      }
      return { ok: false, error: toQueryError(err), log }
    } finally {
      await this.db.exec('ROLLBACK')
    }
  }
}
