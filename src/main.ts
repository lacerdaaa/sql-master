import { WorkerDatabase } from './db/client'
import { LocalStorageProgressStore } from './engine/progress'
import { DEFAULT_STORY_ID, STORIES } from './stories'
import { App } from './ui/app'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '@fontsource/ibm-plex-mono/latin-600.css'
import '@fontsource/ibm-plex-sans/latin-400.css'
import '@fontsource/ibm-plex-sans/latin-500.css'
import '@fontsource/ibm-plex-sans/latin-600.css'
import '@fontsource/special-elite/latin-400.css'
import './ui/styles.css'

{
  const story = STORIES[DEFAULT_STORY_ID]!
  let app: App | null = null
  const db = new WorkerDatabase(story.id, (status) => app?.setDbStatus(status))
  app = new App(story, db, new LocalStorageProgressStore())
  app.mount()
  db.start().catch((err: unknown) => app?.setDbStatus('failed', err instanceof Error ? err.message : String(err)))
}
