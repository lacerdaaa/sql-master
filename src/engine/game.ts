import { achievementsAfterQuery, achievementsAfterSolve } from './achievements'
import { emptyMissionProgress, type MissionProgress, type Progress } from './progress'
import { rankFor, type Rank } from './ranks'
import { starsFor, xpFor } from './scoring'
import type { Chapter, Mission, Story } from './types'

export type GameEvent =
  | { type: 'xp'; amount: number }
  | { type: 'rank-up'; rank: Rank }
  | { type: 'achievement'; id: string }
  | { type: 'clue'; missionId: string }
  | { type: 'chapter-complete'; chapterId: string }

export interface Update {
  progress: Progress
  events: GameEvent[]
}

export function missionProgress(progress: Progress, missionId: string): MissionProgress {
  return progress.missions[missionId] ?? emptyMissionProgress()
}

export function findMission(story: Story, missionId: string): { chapter: Chapter; mission: Mission; index: number } | null {
  for (const chapter of story.chapters) {
    const index = chapter.missions.findIndex((m) => m.id === missionId)
    if (index >= 0) return { chapter, mission: chapter.missions[index]!, index }
  }
  return null
}

/** Missions unlock in order: each one needs the previous mission of its chapter solved. */
export function isUnlocked(story: Story, progress: Progress, missionId: string): boolean {
  const found = findMission(story, missionId)
  if (!found) return false
  if (found.index === 0) {
    const chapterIndex = story.chapters.indexOf(found.chapter)
    if (chapterIndex === 0) return true
    const previous = story.chapters[chapterIndex - 1]!
    return previous.missions.every((m) => missionProgress(progress, m.id).solved)
  }
  const previous = found.chapter.missions[found.index - 1]!
  return missionProgress(progress, previous.id).solved
}

/** The first unlocked mission not solved yet, or the last mission when everything is done. */
export function currentMissionId(story: Story, progress: Progress): string {
  const all = story.chapters.flatMap((c) => c.missions)
  const next = all.find((m) => !missionProgress(progress, m.id).solved && isUnlocked(story, progress, m.id))
  return (next ?? all[all.length - 1]!).id
}

function withMission(progress: Progress, missionId: string, patch: Partial<MissionProgress>): Progress {
  return {
    ...progress,
    missions: { ...progress.missions, [missionId]: { ...missionProgress(progress, missionId), ...patch } },
  }
}

function unlock(progress: Progress, ids: string[], when: Date): Update {
  const achievements = { ...progress.achievements }
  for (const id of ids) achievements[id] = when.toISOString()
  return { progress: { ...progress, achievements }, events: ids.map((id) => ({ type: 'achievement', id })) }
}

export function recordQuery(progress: Progress, ok: boolean, now = new Date()): Update {
  const next: Progress = {
    ...progress,
    stats: {
      ...progress.stats,
      queriesRun: progress.stats.queriesRun + 1,
      queryErrors: progress.stats.queryErrors + (ok ? 0 : 1),
    },
  }
  return unlock(next, achievementsAfterQuery(next), now)
}

export function saveDraft(progress: Progress, missionId: string, sql: string): Progress {
  return withMission(progress, missionId, { draft: sql })
}

export function revealHint(progress: Progress, mission: Mission): Progress {
  const current = missionProgress(progress, mission.id)
  if (current.solved || current.hintsUsed >= mission.hints.length) return progress
  return withMission(progress, mission.id, { hintsUsed: current.hintsUsed + 1 })
}

export function recordWrongAnswer(progress: Progress, missionId: string): Progress {
  const current = missionProgress(progress, missionId)
  const next = current.solved ? progress : withMission(progress, missionId, { attempts: current.attempts + 1 })
  return current.solved ? next : { ...next, stats: { ...next.stats, firstTryStreak: 0 } }
}

/**
 * Applies a correct answer. Replaying a solved mission keeps the best score
 * and never pays XP twice.
 */
export function recordCorrectAnswer(
  progress: Progress,
  story: Story,
  missionId: string,
  sql: string,
  now = new Date(),
): Update {
  const found = findMission(story, missionId)
  if (!found) return { progress, events: [] }
  const { chapter, mission } = found
  const before = missionProgress(progress, missionId)

  if (before.solved) {
    return { progress: withMission(progress, missionId, { bestSql: sql }), events: [] }
  }

  const xpEarned = xpFor(mission.xp, before.hintsUsed)
  const rankBefore = rankFor(progress.xp, story.ranks)
  let next: Progress = withMission(progress, missionId, {
    solved: true,
    stars: starsFor(before.hintsUsed),
    xpEarned,
    solvedAt: now.toISOString(),
    bestSql: sql,
  })
  next = {
    ...next,
    xp: progress.xp + xpEarned,
    clues: next.clues.includes(missionId) ? next.clues : [...next.clues, missionId],
    stats: {
      ...next.stats,
      firstTryStreak: before.attempts === 0 ? next.stats.firstTryStreak + 1 : 0,
    },
  }

  const events: GameEvent[] = [{ type: 'xp', amount: xpEarned }, { type: 'clue', missionId }]
  const rankAfter = rankFor(next.xp, story.ranks)
  if (rankAfter.id !== rankBefore.id) events.push({ type: 'rank-up', rank: rankAfter })
  if (chapter.missions.every((m) => missionProgress(next, m.id).solved)) {
    events.push({ type: 'chapter-complete', chapterId: chapter.id })
  }

  const earned = achievementsAfterSolve(next, {
    chapter,
    missionId,
    failedAttempts: before.attempts,
    solvedAt: now,
  })
  const unlocked = unlock(next, earned, now)
  return { progress: unlocked.progress, events: [...events, ...unlocked.events] }
}
