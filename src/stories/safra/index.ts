import type { Story } from '../../engine/types'
import { CHAPTER_1 } from './chapter-1'
import { CHAPTER_2 } from './chapter-2'
import { CHAPTER_3 } from './chapter-3'
import { CHARACTERS, RANKS } from './characters'
import { SCHEMA_DOCS } from './schema'
import { generateSafra } from './seed'

export const SAFRA: Story = {
  id: 'safra',
  title: 'Safra de Dados',
  tagline: 'Três sistemas, nenhum acordo entre eles. O primeiro data warehouse da empresa precisa bater com o financeiro.',
  storyDate: '2026-07-06',
  characters: CHARACTERS,
  schema: SCHEMA_DOCS,
  ranks: RANKS,
  chapters: [CHAPTER_1, CHAPTER_2, CHAPTER_3],
  upcoming: { number: 4, title: 'Primeira carga', concepts: 'INSERT … SELECT, busca de chaves, ON CONFLICT e deduplicação' },
  seedSql: () => generateSafra().sql,
}
