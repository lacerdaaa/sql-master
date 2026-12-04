import type { Character } from '../../engine/types'
import type { Rank } from '../../engine/ranks'

export const CHARACTERS: Character[] = [
  { id: 'bianca', name: 'Bianca Rocha', role: 'Head de Dados', initials: 'BR', color: '#7fa7c9' },
  { id: 'valdir', name: 'Valdir Moreira', role: 'Gerente de Operações', initials: 'VM', color: '#c9a46f' },
  { id: 'sonia', name: 'Sônia Kato', role: 'Controller', initials: 'SK', color: '#a98bc4' },
]

export const RANKS: Rank[] = [
  { id: 'intern', title: 'Estagiário de Dados', minXp: 0 },
  { id: 'analyst', title: 'Analista de Dados Júnior', minXp: 300 },
  { id: 'junior', title: 'Engenheiro de Dados Júnior', minXp: 900 },
  { id: 'mid', title: 'Engenheiro de Dados Pleno', minXp: 1800 },
  { id: 'senior', title: 'Engenheiro de Dados Sênior', minXp: 3000 },
  { id: 'architect', title: 'Arquiteto de Dados', minXp: 4500 },
  { id: 'head', title: 'Head de Dados', minXp: 6500 },
]
