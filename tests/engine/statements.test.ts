import { describe, expect, it } from 'vitest'
import { classifyStatement, splitStatements } from '../../src/engine/statements'

describe('splitStatements', () => {
  it('splits on top-level semicolons and trims', () => {
    expect(splitStatements('select 1; select 2 ;\n select 3')).toEqual(['select 1', 'select 2', 'select 3'])
  })

  it('ignores semicolons inside literals, identifiers and comments', () => {
    expect(splitStatements(`select ';' as "a;b"; -- x; y\nselect 2 /* ; */`)).toEqual([
      `select ';' as "a;b"`,
      '-- x; y\nselect 2 /* ; */',
    ])
  })

  it('ignores semicolons inside dollar-quoted bodies', () => {
    const fn = 'create function f() returns int as $$ select 1; $$ language sql'
    expect(splitStatements(`${fn}; select f()`)).toEqual([fn, 'select f()'])
  })

  it('drops empty statements and comment-only leftovers', () => {
    expect(splitStatements(';; select 1;  -- done\n')).toEqual(['select 1'])
  })
})

describe('classifyStatement', () => {
  it.each([
    ['BEGIN', 'begin'],
    ['start transaction', 'begin'],
    ['commit', 'commit'],
    ['END', 'commit'],
    ['rollback', 'rollback'],
    ['ABORT', 'rollback'],
    ['rollback to savepoint a', 'other'],
    ['ROLLBACK TO a', 'other'],
    ['savepoint a', 'other'],
    ['-- comment\nbegin', 'begin'],
    ['select begin_date from t', 'other'],
  ])('%s → %s', (sql, kind) => {
    expect(classifyStatement(sql)).toBe(kind)
  })
})
