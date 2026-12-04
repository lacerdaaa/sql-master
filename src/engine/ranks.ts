export interface Rank {
  id: string
  title: string
  minXp: number
}

export const RANKS: Rank[] = [
  { id: 'intern', title: 'Estagiário', minXp: 0 },
  { id: 'junior', title: 'Analista Júnior', minXp: 250 },
  { id: 'mid', title: 'Analista Pleno', minXp: 700 },
  { id: 'senior', title: 'Analista Sênior', minXp: 1500 },
  { id: 'specialist', title: 'Especialista em Fraude', minXp: 2600 },
  { id: 'coordinator', title: 'Coordenador de Investigações', minXp: 4000 },
  { id: 'head', title: 'Head de Prevenção a Fraudes', minXp: 6500 },
  { id: 'director', title: 'Diretor de Segurança Financeira', minXp: 8500 },
]

export function rankFor(xp: number): Rank {
  return [...RANKS].reverse().find((r) => xp >= r.minXp) ?? RANKS[0]!
}

export function nextRank(xp: number): Rank | null {
  return RANKS.find((r) => r.minXp > xp) ?? null
}

/** Progress from the current rank to the next, between 0 and 1. */
export function rankProgress(xp: number): number {
  const current = rankFor(xp)
  const next = nextRank(xp)
  if (!next) return 1
  return (xp - current.minXp) / (next.minXp - current.minXp)
}
