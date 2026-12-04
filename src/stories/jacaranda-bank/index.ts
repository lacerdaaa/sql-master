import type { Story } from '../../engine/types'
import { CHAPTER_1 } from './chapter-1'
import { CHAPTER_2 } from './chapter-2'
import { CHAPTER_3 } from './chapter-3'
import { CHAPTER_4 } from './chapter-4'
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
  chapters: [CHAPTER_1, CHAPTER_2, CHAPTER_3, CHAPTER_4],
  upcoming: { number: 5, title: 'Linha do tempo', concepts: 'Window functions: ROW_NUMBER, LAG e somas acumuladas' },
  seedSql: () => generateWorld().sql,
}
