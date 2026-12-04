import { describe, expect, it } from 'vitest'
import { findForbiddenStatement, stripCommentsAndLiterals } from '../../src/engine/sql-guard'

describe('stripCommentsAndLiterals', () => {
  it('removes line and block comments', () => {
    expect(stripCommentsAndLiterals('select 1 -- commit\n/* rollback */ from t')).toBe('select 1  \n  from t')
  })

  it('blanks out string literals and quoted identifiers', () => {
    expect(stripCommentsAndLiterals(`select 'commit', "begin" from t`)).toBe(`select '', "" from t`)
  })

  it('handles escaped quotes inside literals', () => {
    expect(stripCommentsAndLiterals(`select 'it''s commit'`)).toBe(`select ''`)
  })

  it('handles dollar-quoted strings', () => {
    expect(stripCommentsAndLiterals('select $$commit$$, $tag$ rollback $tag$')).toBe('select $$$$, $$$$')
  })
})

describe('findForbiddenStatement', () => {
  it('allows ordinary queries', () => {
    expect(findForbiddenStatement('SELECT * FROM transactions WHERE amount > 10')).toBeNull()
  })

  it('allows keywords that only appear inside strings or comments', () => {
    expect(findForbiddenStatement(`select 'commit' -- rollback`)).toBeNull()
  })

  it('allows identifiers that merely contain a keyword', () => {
    expect(findForbiddenStatement('select begin_date, committed from t')).toBeNull()
  })

  it.each(['COMMIT', 'rollback', 'begin', 'END', 'START TRANSACTION', 'savepoint a', 'release a', 'rollback to a'])(
    'allows %s, which the sandbox emulates',
    (sql) => {
      expect(findForbiddenStatement(`select 1; ${sql}`)).toBeNull()
    },
  )

  it('blocks two-phase commit and the internal savepoints', () => {
    expect(findForbiddenStatement('prepare transaction x')).not.toBeNull()
    expect(findForbiddenStatement("commit prepared 'x'")).not.toBeNull()
    expect(findForbiddenStatement('rollback to savepoint sqlmaster_user_tx')).not.toBeNull()
  })

  it('blocks session-level changes that could survive the sandbox', () => {
    expect(findForbiddenStatement('reset all')).not.toBeNull()
    expect(findForbiddenStatement('set session authorization x')).not.toBeNull()
    expect(findForbiddenStatement('discard all')).not.toBeNull()
  })
})
