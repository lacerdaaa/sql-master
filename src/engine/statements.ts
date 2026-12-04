import { stripCommentsAndLiterals } from './sql-guard'

/**
 * Splits a script into statements on top-level semicolons, ignoring semicolons
 * inside comments, string literals, quoted identifiers and dollar-quoted bodies.
 * Statements keep their original text; empty ones (only comments or spaces) are dropped.
 */
export function splitStatements(sql: string): string[] {
  const statements: string[] = []
  let start = 0
  let i = 0
  const push = (end: number) => {
    const text = sql.slice(start, end)
    if (stripCommentsAndLiterals(text).trim()) statements.push(text.trim())
  }

  while (i < sql.length) {
    const ch = sql[i]!
    const next = sql[i + 1]

    if (ch === '-' && next === '-') {
      const end = sql.indexOf('\n', i)
      i = end === -1 ? sql.length : end
      continue
    }
    if (ch === '/' && next === '*') {
      const end = sql.indexOf('*/', i + 2)
      i = end === -1 ? sql.length : end + 2
      continue
    }
    if (ch === "'" || ch === '"') {
      let j = i + 1
      while (j < sql.length) {
        if (sql[j] === ch) {
          if (sql[j + 1] === ch) {
            j += 2
            continue
          }
          break
        }
        j++
      }
      i = j + 1
      continue
    }
    if (ch === '$') {
      const tag = /^\$[A-Za-z_]*\$/.exec(sql.slice(i))
      if (tag) {
        const end = sql.indexOf(tag[0], i + tag[0].length)
        i = end === -1 ? sql.length : end + tag[0].length
        continue
      }
    }
    if (ch === ';') {
      push(i)
      start = i + 1
    }
    i++
  }
  push(sql.length)
  return statements
}

export type StatementKind = 'begin' | 'commit' | 'rollback' | 'other'

/** Classifies transaction control so the sandbox can emulate it with savepoints. */
export function classifyStatement(statement: string): StatementKind {
  const s = stripCommentsAndLiterals(statement).trim().toLowerCase()
  if (/^(begin|start\s+transaction)\b/.test(s)) return 'begin'
  if (/^(commit|end)\b/.test(s)) return 'commit'
  // ROLLBACK TO SAVEPOINT is a regular statement inside the player's transaction.
  if (/^(rollback|abort)\b/.test(s) && !/^rollback\s+(work\s+|transaction\s+)?to\b/.test(s)) return 'rollback'
  return 'other'
}
