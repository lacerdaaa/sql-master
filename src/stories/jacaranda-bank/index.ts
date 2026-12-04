import type { Story } from '../../engine/types'
import { CHAPTER_1 } from './chapter-1'
import { CHARACTERS } from './characters'
import { SCHEMA_DOCS } from './schema'
import { generateWorld } from './seed'

export const JACARANDA_BANK: Story = {
  id: 'jacaranda-bank',
  title: 'O Caso Jacarandá',
  tagline: 'Dinheiro some das contas toda madrugada. O banco de dados sabe quem foi.',
  storyDate: '2026-11-30',
  characters: CHARACTERS,
  schema: SCHEMA_DOCS,
  chapters: [CHAPTER_1],
  seedSql: () => generateWorld().sql,
}
