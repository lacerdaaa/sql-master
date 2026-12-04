import type { QueryOutcome } from '../engine/types'

export type WorkerRequest = { type: 'init'; storyId: string } | { type: 'run'; id: number; sql: string; verify?: string }

export type WorkerResponse =
  | { type: 'ready'; seedMs: number }
  | { type: 'init-failed'; message: string }
  | { type: 'result'; id: number; outcome: QueryOutcome }
