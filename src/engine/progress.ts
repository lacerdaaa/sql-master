export interface MissionProgress {
  attempts: number
  hintsUsed: number
  solved: boolean
  stars: number
  xpEarned: number
  solvedAt?: string
  bestSql?: string
  draft?: string
}

export interface Progress {
  version: 1
  storyId: string
  xp: number
  missions: Record<string, MissionProgress>
  /** Achievement id -> ISO date it was unlocked. */
  achievements: Record<string, string>
  /** Mission ids whose clue is in the notebook, in unlock order. */
  clues: string[]
  stats: {
    queriesRun: number
    queryErrors: number
    firstTryStreak: number
  }
  seenIntro: boolean
}

export function emptyProgress(storyId: string): Progress {
  return {
    version: 1,
    storyId,
    xp: 0,
    missions: {},
    achievements: {},
    clues: [],
    stats: { queriesRun: 0, queryErrors: 0, firstTryStreak: 0 },
    seenIntro: false,
  }
}

export function emptyMissionProgress(): MissionProgress {
  return { attempts: 0, hintsUsed: 0, solved: false, stars: 0, xpEarned: 0 }
}

/**
 * Where progress lives. Local storage today; an HTTP API with accounts
 * and leaderboards can implement the same contract later.
 */
export interface ProgressStore {
  load(storyId: string): Progress
  save(progress: Progress): void
  reset(storyId: string): void
}

export class MemoryProgressStore implements ProgressStore {
  private readonly data = new Map<string, Progress>()

  load(storyId: string): Progress {
    return structuredClone(this.data.get(storyId) ?? emptyProgress(storyId))
  }

  save(progress: Progress): void {
    this.data.set(progress.storyId, structuredClone(progress))
  }

  reset(storyId: string): void {
    this.data.delete(storyId)
  }
}

export class LocalStorageProgressStore implements ProgressStore {
  private readonly fallback = new MemoryProgressStore()

  constructor(private readonly prefix = 'sql-master:progress:') {}

  load(storyId: string): Progress {
    try {
      const raw = localStorage.getItem(this.prefix + storyId)
      if (!raw) return this.fallback.load(storyId)
      const parsed = JSON.parse(raw) as Progress
      if (parsed.version !== 1 || parsed.storyId !== storyId) return emptyProgress(storyId)
      return { ...emptyProgress(storyId), ...parsed, stats: { ...emptyProgress(storyId).stats, ...parsed.stats } }
    } catch {
      return this.fallback.load(storyId)
    }
  }

  save(progress: Progress): void {
    this.fallback.save(progress)
    try {
      localStorage.setItem(this.prefix + progress.storyId, JSON.stringify(progress))
    } catch {
      // Storage can be unavailable (private mode, sandboxed frames): keep the in-memory copy.
    }
  }

  reset(storyId: string): void {
    this.fallback.reset(storyId)
    try {
      localStorage.removeItem(this.prefix + storyId)
    } catch {
      // Nothing to clear.
    }
  }
}
