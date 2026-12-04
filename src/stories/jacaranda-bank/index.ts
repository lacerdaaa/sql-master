import type { Story } from '../../engine/types'
import { CHAPTER_1 } from './chapter-1'
import { CHAPTER_2 } from './chapter-2'
import { CHAPTER_3 } from './chapter-3'
import { CHAPTER_4 } from './chapter-4'
import { CHAPTER_5 } from './chapter-5'
import { CHAPTER_6 } from './chapter-6'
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
  chapters: [CHAPTER_1, CHAPTER_2, CHAPTER_3, CHAPTER_4, CHAPTER_5, CHAPTER_6],
  upcoming: { number: 7, title: 'Fechando o cerco', concepts: 'UPDATE em transação, índices e EXPLAIN' },
  seedSql: () => generateWorld().sql,
}
