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

export type QueryOutcome = { ok: true; result: QueryResult } | { ok: false; error: QueryError }

/** Anything able to run SQL inside a throwaway transaction. */
export interface SqlRunner {
  run(sql: string): Promise<QueryOutcome>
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
  /** SQL that creates and fills the story database. */
  seedSql: () => string
}
