import { describe, expect, it } from 'vitest'
import {
  currentMissionId,
  isUnlocked,
  recordCorrectAnswer,
  recordQuery,
  recordWrongAnswer,
  revealHint,
} from '../../src/engine/game'
import { emptyProgress } from '../../src/engine/progress'
import { nextRank, rankFor, rankProgress } from '../../src/engine/ranks'
import { hintCost, starsFor, xpFor } from '../../src/engine/scoring'
import type { Mission, Story } from '../../src/engine/types'

function mission(id: string, xp = 100): Mission {
  return {
    id,
    title: id,
    concepts: [],
    briefing: [],
    task: '',
    lesson: { title: '', body: '', example: '' },
    solution: 'select 1',
    check: {},
    hints: ['a', 'b', 'c'],
    xp,
    clue: { title: '', body: '' },
  }
}

const story: Story = {
  id: 'test',
  title: 'Test',
  tagline: '',
  storyDate: '2026-11-30',
  characters: [],
  schema: [],
  chapters: [
    { id: 'c1', number: 1, title: 'One', synopsis: '', missions: [mission('m1', 200), mission('m2', 100)], epilogue: [] },
    { id: 'c2', number: 2, title: 'Two', synopsis: '', missions: [mission('m3')], epilogue: [] },
  ],
  seedSql: () => '',
}

const noon = new Date('2026-12-04T12:00:00')

describe('scoring', () => {
  it('costs a star per hint, keeping at least one', () => {
    expect([0, 1, 2, 3].map(starsFor)).toEqual([3, 2, 1, 1])
  })

  it('costs 20% xp per hint down to 40%', () => {
    expect([0, 1, 2, 3, 4].map((h) => xpFor(100, h))).toEqual([100, 80, 60, 40, 40])
    expect(hintCost(100, 0)).toBe(20)
    expect(hintCost(100, 3)).toBe(0)
  })
})

describe('ranks', () => {
  it('maps xp to ranks', () => {
    expect(rankFor(0).id).toBe('intern')
    expect(rankFor(250).id).toBe('junior')
    expect(nextRank(250)?.id).toBe('mid')
    expect(rankProgress(475)).toBeCloseTo(0.5)
  })
})

describe('story ranks', () => {
  it('uses the story ladder when it has one', () => {
    const ladder = [
      { id: 'a', title: 'Trainee', minXp: 0 },
      { id: 'b', title: 'Engenheiro', minXp: 100 },
    ]
    expect(rankFor(150, ladder).title).toBe('Engenheiro')
    expect(nextRank(0, ladder)?.title).toBe('Engenheiro')
    const custom = { ...story, ranks: ladder }
    const { events } = recordCorrectAnswer(emptyProgress('test'), custom, 'm1', 'x', noon)
    expect(events).toContainEqual({ type: 'rank-up', rank: ladder[1] })
  })
})

describe('mission unlocking', () => {
  it('unlocks missions one after the other', () => {
    let p = emptyProgress('test')
    expect(isUnlocked(story, p, 'm1')).toBe(true)
    expect(isUnlocked(story, p, 'm2')).toBe(false)
    expect(currentMissionId(story, p)).toBe('m1')
    p = recordCorrectAnswer(p, story, 'm1', 'select 1', noon).progress
    expect(isUnlocked(story, p, 'm2')).toBe(true)
    expect(isUnlocked(story, p, 'm3')).toBe(false)
    expect(currentMissionId(story, p)).toBe('m2')
  })
})

describe('recordCorrectAnswer', () => {
  it('pays xp, unlocks the clue and opening achievements', () => {
    const { progress, events } = recordCorrectAnswer(emptyProgress('test'), story, 'm1', 'select 1', noon)
    expect(progress.xp).toBe(200)
    expect(progress.missions.m1).toMatchObject({ solved: true, stars: 3, xpEarned: 200 })
    expect(progress.clues).toEqual(['m1'])
    const achievements = events.filter((e) => e.type === 'achievement').map((e) => e.type === 'achievement' && e.id)
    expect(achievements).toEqual(expect.arrayContaining(['case-opened', 'first-try']))
  })

  it('applies hint penalties', () => {
    let p = revealHint(emptyProgress('test'), mission('m1', 200))
    p = revealHint(p, mission('m1', 200))
    const { progress } = recordCorrectAnswer(p, story, 'm1', 'select 1', noon)
    expect(progress.missions.m1).toMatchObject({ stars: 1, xpEarned: 120 })
  })

  it('never pays twice for the same mission', () => {
    const first = recordCorrectAnswer(emptyProgress('test'), story, 'm1', 'select 1', noon).progress
    const again = recordCorrectAnswer(first, story, 'm1', 'select 2', noon)
    expect(again.progress.xp).toBe(200)
    expect(again.events).toEqual([])
    expect(again.progress.missions.m1?.bestSql).toBe('select 2')
  })

  it('announces rank ups and chapter completion', () => {
    let p = recordCorrectAnswer(emptyProgress('test'), story, 'm1', 'x', noon).progress
    const { events, progress } = recordCorrectAnswer(p, story, 'm2', 'x', noon)
    p = progress
    expect(events).toContainEqual({ type: 'rank-up', rank: expect.objectContaining({ id: 'junior' }) })
    expect(events).toContainEqual({ type: 'chapter-complete', chapterId: 'c1' })
    expect(p.achievements['chapter-closed']).toBeDefined()
    expect(p.achievements['own-instinct']).toBeDefined()
  })

  it('tracks first-try streaks and persistence', () => {
    let p = emptyProgress('test')
    for (let i = 0; i < 5; i++) p = recordWrongAnswer(p, 'm1')
    const { progress, events } = recordCorrectAnswer(p, story, 'm1', 'x', noon)
    expect(progress.stats.firstTryStreak).toBe(0)
    expect(events).toContainEqual({ type: 'achievement', id: 'persistent' })
    expect(events).not.toContainEqual({ type: 'achievement', id: 'first-try' })
  })

  it('rewards night owls', () => {
    const night = new Date('2026-12-04T02:30:00')
    const { events } = recordCorrectAnswer(emptyProgress('test'), story, 'm1', 'x', night)
    expect(events).toContainEqual({ type: 'achievement', id: 'night-owl' })
  })
})

describe('recordQuery', () => {
  it('counts queries and errors', () => {
    let update = recordQuery(emptyProgress('test'), true, noon)
    expect(update.events).toEqual([{ type: 'achievement', id: 'first-query' }])
    let p = update.progress
    for (let i = 0; i < 10; i++) {
      update = recordQuery(p, false, noon)
      p = update.progress
    }
    expect(p.stats).toMatchObject({ queriesRun: 11, queryErrors: 10 })
    expect(p.achievements['learning-from-errors']).toBeDefined()
  })
})

describe('revealHint', () => {
  it('stops at the last hint and after solving', () => {
    const m = mission('m1')
    let p = emptyProgress('test')
    for (let i = 0; i < 5; i++) p = revealHint(p, m)
    expect(p.missions.m1?.hintsUsed).toBe(3)
  })
})
