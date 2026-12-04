import type { Rank } from './ranks'

/** A value as returned by the database, after text parsers are applied. */
export type SqlValue = string | number | boolean | null | Record<string, unknown> | unknown[]

export interface QueryColumn {
  name: string
  dataTypeId: number
}

export interface QueryResult {
  columns: QueryColumn[]
  rows: SqlValue[][]
  /** Command tag of the statement that produced the result (SELECT, UPDATE...). */
  command: string
  durationMs: number
}

export interface QueryError {
  message: string
  /** Postgres SQLSTATE code when available. */
  code?: string
  position?: number
}

/** One executed statement of a script, as shown in the command log. */
export interface StatementLog {
  command: string
  rows?: number
}

export interface QueryRun {
  /** The last statement that returned columns, or the last statement. */
  result: QueryResult
  log: StatementLog[]
  /** Things the player should know, such as an open transaction being discarded. */
  notices: string[]
  /** Result of the verification query, run after the script inside the same transaction. */
  verify?: QueryResult
}

export type QueryOutcome = ({ ok: true } & QueryRun) | { ok: false; error: QueryError; log: StatementLog[] }

export interface RunOptions {
  /** SQL run before the player's script, to build the state a mission starts from. */
  setup?: string
  /** Run the player's script twice in a row, to check that it is idempotent. */
  runTwice?: boolean
  /** Query that inspects the database state after the script ran. */
  verify?: string
}

/** Anything able to run SQL inside a throwaway transaction. */
export interface SqlRunner {
  run(sql: string, options?: RunOptions): Promise<QueryOutcome>
}

export interface Character {
  id: string
  name: string
  role: string
  /** Two-letter initials shown in the avatar. */
  initials: string
  color: string
}

export interface BriefingLine {
  from: string
  text: string
}

export interface Lesson {
  title: string
  body: string
  example: string
}

export interface CheckRules {
  /** When true the row order must match the reference query. */
  orderMatters?: boolean
  /** Script missions: the verification output must match this regex instead of the reference result. */
  verifyPattern?: string
  /** When set, the result columns must be named exactly like this, in order. */
  columnNames?: string[]
}

export interface Clue {
  title: string
  body: string
}

export interface Mission {
  id: string
  title: string
  concepts: string[]
  briefing: BriefingLine[]
  task: string
  lesson: Lesson
  solution: string
  check: CheckRules
  hints: string[]
  xp: number
  clue: Clue
  /**
   * Script missions: a query run after the player's script, inside the same
   * transaction. Grading compares its result instead of the script's output.
   */
  verify?: string
  /** SQL run before the player's script (and before the solution), e.g. tables from earlier chapters. */
  setup?: string
  /** Tables that exist in this mission besides the story schema (usually created by the setup). */
  tables?: TableDoc[]
  /** A model to show as a diagram in the briefing, such as the tables the player must create. */
  diagram?: TableDoc[]
  /** Script missions: grade the state after running the player's script twice. */
  idempotent?: boolean
  boss?: boolean
  starterSql?: string
}

export interface Chapter {
  id: string
  number: number
  title: string
  synopsis: string
  missions: Mission[]
  epilogue: BriefingLine[]
}

/** A chapter that is announced but not playable yet. */
export interface UpcomingChapter {
  number: number
  title: string
  concepts: string
}

export interface ColumnDoc {
  name: string
  type: string
  description: string
  primaryKey?: boolean
  /** Foreign key target as 'table.column'. */
  references?: string
}

export interface TableDoc {
  name: string
  description: string
  columns: ColumnDoc[]
}

export interface Story {
  id: string
  title: string
  tagline: string
  /** The in-story "today", used by briefings. */
  storyDate: string
  characters: Character[]
  /** Documentation of the story database, shown in the schema explorer. */
  schema: TableDoc[]
  chapters: Chapter[]
  upcoming?: UpcomingChapter
  /** Career ladder for this story; defaults to the fraud-team ranks. */
  ranks?: Rank[]
  /** Shown after the last chapter's epilogue when nothing is announced. */
  ending?: string
  /** SQL that creates and fills the story database. */
  seedSql: () => string
}
