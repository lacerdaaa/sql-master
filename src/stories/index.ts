import type { Story } from '../engine/types'
import { JACARANDA_BANK } from './jacaranda-bank'
import { SAFRA } from './safra'

export const STORIES: Record<string, Story> = {
  [JACARANDA_BANK.id]: JACARANDA_BANK,
  [SAFRA.id]: SAFRA,
}

export const DEFAULT_STORY_ID = JACARANDA_BANK.id

const STORY_KEY = 'sql-master:story'

/** The story to open: the URL hash wins, then the last story played, then the default. */
export function chooseStory(hash: string): Story {
  const fromHash = STORIES[hash.replace(/^#/, '')]
  if (fromHash) return fromHash
  try {
    const last = STORIES[localStorage.getItem(STORY_KEY) ?? '']
    if (last) return last
  } catch {
    // Storage unavailable: fall back to the default story.
  }
  return STORIES[DEFAULT_STORY_ID]!
}

export function rememberStory(storyId: string): void {
  try {
    localStorage.setItem(STORY_KEY, storyId)
  } catch {
    // Storage unavailable: the hash still carries the choice.
  }
}
