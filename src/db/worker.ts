/// <reference lib="webworker" />
import { PGlite } from '@electric-sql/pglite'
import { SandboxedRunner } from '../engine/sandbox'
import { STORIES } from '../stories'
import type { WorkerRequest, WorkerResponse } from './protocol'

declare const self: DedicatedWorkerGlobalScope

let runner: SandboxedRunner | null = null
// Queries run one at a time: PGlite is single-connection.
let queue: Promise<void> = Promise.resolve()

const post = (message: WorkerResponse) => self.postMessage(message)

async function init(storyId: string) {
  const story = STORIES[storyId]
  if (!story) throw new Error(`História desconhecida: ${storyId}`)
  const started = performance.now()
  const db = await PGlite.create()
  await db.exec(story.seedSql())
  runner = new SandboxedRunner(db)
  post({ type: 'ready', seedMs: Math.round(performance.now() - started) })
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const message = event.data
  if (message.type === 'init') {
    init(message.storyId).catch((err: unknown) =>
      post({ type: 'init-failed', message: err instanceof Error ? err.message : String(err) }),
    )
    return
  }

  queue = queue.then(async () => {
    if (!runner) {
      post({ type: 'result', id: message.id, outcome: { ok: false, error: { message: 'O banco ainda está carregando.' }, log: [] } })
      return
    }
    post({ type: 'result', id: message.id, outcome: await runner.run(message.sql, { verify: message.verify }) })
  })
}
