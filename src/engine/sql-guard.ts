/**
 * Every player script runs inside a transaction that is always rolled back.
 * BEGIN, COMMIT and ROLLBACK are emulated with savepoints by the sandbox, so
 * they are allowed. These statements would still escape or break the sandbox,
 * so they are refused before reaching the database.
 */
const FORBIDDEN_STATEMENTS: { pattern: RegExp; label: string }[] = [
  { pattern: /^prepare\s+transaction\b/, label: 'PREPARE TRANSACTION' },
  { pattern: /^(commit|rollback)\s+prepared\b/, label: 'COMMIT PREPARED' },
  { pattern: /^set\s+session\s+authorization\b/, label: 'SET SESSION AUTHORIZATION' },
  { pattern: /^(reset|discard)\b/, label: 'RESET' },
  { pattern: /\bsqlmaster_/, label: 'savepoints internos do jogo' },
]

/** Replaces comments with spaces and empties string literals and quoted identifiers. */
export function stripCommentsAndLiterals(sql: string): string {
  let out = ''
  let i = 0
  while (i < sql.length) {
    const ch = sql[i]!
    const next = sql[i + 1]

    if (ch === '-' && next === '-') {
      const end = sql.indexOf('\n', i)
      i = end === -1 ? sql.length : end
      out += ' '
      continue
    }

    if (ch === '/' && next === '*') {
      const end = sql.indexOf('*/', i + 2)
      i = end === -1 ? sql.length : end + 2
      out += ' '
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
      out += ch + ch
      i = j + 1
      continue
    }

    if (ch === '$') {
      const tag = /^\$[A-Za-z_]*\$/.exec(sql.slice(i))
      if (tag) {
        const end = sql.indexOf(tag[0], i + tag[0].length)
        i = end === -1 ? sql.length : end + tag[0].length
        out += '$$$$'
        continue
      }
    }

    out += ch
    i++
  }
  return out
}

/** Returns the label of the first statement that would escape the sandbox, or null. */
export function findForbiddenStatement(sql: string): string | null {
  const statements = stripCommentsAndLiterals(sql)
    .split(';')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)

  for (const statement of statements) {
    const hit = FORBIDDEN_STATEMENTS.find((f) => f.pattern.test(statement))
    if (hit) return hit.label
  }
  return null
}
