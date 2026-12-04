import type { Story } from '../../engine/types'
import { CHAPTER_1 } from './chapter-1'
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
  chapters: [CHAPTER_1],
  upcoming: { number: 2, title: 'Limpeza', concepts: 'Staging, CAST, to_date, to_number, CASE e regras de limpeza' },
  seedSql: () => generateSafra().sql,
}
