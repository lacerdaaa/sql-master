import type { QueryOutcome, RunOptions, SqlRunner } from '../engine/types'
import type { WorkerRequest, WorkerResponse } from './protocol'

const QUERY_TIMEOUT_MS = 10_000

type Pending = { resolve: (outcome: QueryOutcome) => void; timer: ReturnType<typeof setTimeout> }

/**
 * Talks to the database worker. A query that runs too long is stopped by
 * terminating the worker and starting a fresh one, since the database lives
 * entirely inside it.
 */
export class WorkerDatabase implements SqlRunner {
  private worker: Worker | null = null
  private ready: Promise<void> | null = null
  private nextId = 1
  private readonly pending = new Map<number, Pending>()

  constructor(
    private readonly storyId: string,
    private readonly onStatus: (status: 'loading' | 'ready' | 'restarting') => void = () => {},
  ) {}

  start(): Promise<void> {
    if (this.ready) return this.ready
    this.onStatus('loading')
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    this.worker = worker

    this.ready = new Promise<void>((resolve, reject) => {
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const message = event.data
        if (message.type === 'ready') {
          this.onStatus('ready')
          resolve()
        } else if (message.type === 'init-failed') {
          reject(new Error(message.message))
        } else {
          const pending = this.pending.get(message.id)
          if (!pending) return
          clearTimeout(pending.timer)
          this.pending.delete(message.id)
          pending.resolve(message.outcome)
        }
      }
      worker.onerror = (event) => reject(new Error(event.message || 'Falha ao iniciar o banco de dados.'))
    })

    this.send({ type: 'init', storyId: this.storyId })
    return this.ready
  }

  async run(sql: string, options: RunOptions = {}): Promise<QueryOutcome> {
    await this.start()
    const id = this.nextId++
    return new Promise<QueryOutcome>((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        resolve({
          ok: false,
          error: {
            message: `A consulta passou de ${QUERY_TIMEOUT_MS / 1000}s e foi interrompida. O banco está sendo recarregado.`,
          },
          log: [],
        })
        this.restart()
      }, QUERY_TIMEOUT_MS)
      this.pending.set(id, { resolve, timer })
      this.send({ type: 'run', id, sql, verify: options.verify })
    })
  }

  private restart() {
    this.onStatus('restarting')
    this.worker?.terminate()
    for (const [, pending] of this.pending) {
      clearTimeout(pending.timer)
      pending.resolve({ ok: false, error: { message: 'O banco foi reiniciado. Rode a consulta de novo.' }, log: [] })
    }
    this.pending.clear()
    this.worker = null
    this.ready = null
    void this.start()
  }

  private send(message: WorkerRequest) {
    this.worker?.postMessage(message)
  }
}
