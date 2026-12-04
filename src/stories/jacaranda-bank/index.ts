import type { Story } from '../../engine/types'
import { CHAPTER_1 } from './chapter-1'
import { CHAPTER_2 } from './chapter-2'
import { CHAPTER_3 } from './chapter-3'
import { CHAPTER_4 } from './chapter-4'
import { CHAPTER_5 } from './chapter-5'
import { CHAPTER_6 } from './chapter-6'
import { CHAPTER_7 } from './chapter-7'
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
  chapters: [CHAPTER_1, CHAPTER_2, CHAPTER_3, CHAPTER_4, CHAPTER_5, CHAPTER_6, CHAPTER_7],
  ending:
    'Fim do Caso Jacarandá. A próxima história, sobre um data warehouse com ETL e modelagem, está sendo escrita. Até lá, refaça missões para buscar 3 estrelas.',
  seedSql: () => generateWorld().sql,
}
