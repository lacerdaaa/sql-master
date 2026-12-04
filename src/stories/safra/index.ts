import type { Story } from '../../engine/types'
import { CHAPTER_1 } from './chapter-1'
import { CHAPTER_2 } from './chapter-2'
import { CHAPTER_3 } from './chapter-3'
import { CHAPTER_4 } from './chapter-4'
import { CHAPTER_5 } from './chapter-5'
import { CHAPTER_6 } from './chapter-6'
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
  chapters: [CHAPTER_1, CHAPTER_2, CHAPTER_3, CHAPTER_4, CHAPTER_5, CHAPTER_6],
  upcoming: { number: 7, title: 'Fechamento', concepts: 'Conciliação, qualidade de dados, views e views materializadas' },
  seedSql: () => generateSafra().sql,
}
