import type { Story } from '../engine/types'
import { JACARANDA_BANK } from './jacaranda-bank'

export const STORIES: Record<string, Story> = {
  [JACARANDA_BANK.id]: JACARANDA_BANK,
}

export const DEFAULT_STORY_ID = JACARANDA_BANK.id
