import type { Progress } from './progress'
import type { Chapter } from './types'

export interface Achievement {
  id: string
  title: string
  description: string
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-query', title: 'Primeira consulta', description: 'Rodou a primeira consulta no banco.' },
  { id: 'case-opened', title: 'Caso aberto', description: 'Resolveu a primeira missão.' },
  { id: 'first-try', title: 'Na mosca', description: 'Acertou uma missão na primeira tentativa.' },
  { id: 'streak-3', title: 'Em sequência', description: 'Acertou três missões seguidas de primeira.' },
  { id: 'persistent', title: 'Persistente', description: 'Acertou depois de cinco tentativas erradas.' },
  { id: 'night-owl', title: 'Coruja', description: 'Resolveu uma missão entre meia-noite e 5h, como os fraudadores.' },
  { id: 'learning-from-errors', title: 'Aprendendo com os erros', description: 'Leu dez mensagens de erro do Postgres.' },
  { id: 'own-instinct', title: 'Faro próprio', description: 'Fechou um capítulo sem abrir nenhuma dica.' },
  { id: 'chapter-closed', title: 'Fim do expediente', description: 'Concluiu um capítulo inteiro.' },
]

export interface SolveContext {
  chapter: Chapter
  missionId: string
  failedAttempts: number
  solvedAt: Date
}

/** Achievements earned by the progress after a query ran. */
export function achievementsAfterQuery(progress: Progress): string[] {
  const ids: string[] = []
  if (progress.stats.queriesRun >= 1) ids.push('first-query')
  if (progress.stats.queryErrors >= 10) ids.push('learning-from-errors')
  return ids.filter((id) => !progress.achievements[id])
}

/** Achievements earned by the progress right after a mission was solved. */
export function achievementsAfterSolve(progress: Progress, ctx: SolveContext): string[] {
  const ids: string[] = ['case-opened']
  if (ctx.failedAttempts === 0) ids.push('first-try')
  if (progress.stats.firstTryStreak >= 3) ids.push('streak-3')
  if (ctx.failedAttempts >= 5) ids.push('persistent')
  const hour = ctx.solvedAt.getHours()
  if (hour >= 0 && hour < 5) ids.push('night-owl')

  const chapterMissions = ctx.chapter.missions.map((m) => progress.missions[m.id])
  if (chapterMissions.every((m) => m?.solved)) {
    ids.push('chapter-closed')
    if (chapterMissions.every((m) => m?.hintsUsed === 0)) ids.push('own-instinct')
  }
  return ids.filter((id) => !progress.achievements[id])
}
