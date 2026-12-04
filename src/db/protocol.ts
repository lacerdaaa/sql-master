import type { QueryOutcome, RunOptions } from '../engine/types'

export type WorkerRequest = { type: 'init'; storyId: string } | { type: 'run'; id: number; sql: string; options: RunOptions }

export type WorkerResponse =
  | { type: 'ready'; seedMs: number }
  | { type: 'init-failed'; message: string }
  | { type: 'result'; id: number; outcome: QueryOutcome }
