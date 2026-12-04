import { closeCompletion } from '@codemirror/autocomplete'
import type { EditorView } from '@codemirror/view'
import { ACHIEVEMENTS } from '../engine/achievements'
import { explainError } from '../engine/error-hints'
import { expectedOf, grade, isScriptMission, runOptionsFor } from '../engine/grading'
import {
  currentMissionId,
  findMission,
  isUnlocked,
  missionProgress,
  recordCorrectAnswer,
  recordQuery,
  recordWrongAnswer,
  revealHint,
  saveDraft,
  type GameEvent,
} from '../engine/game'
import type { Progress, ProgressStore } from '../engine/progress'
import { nextRank, rankFor, rankProgress } from '../engine/ranks'
import { hintCost } from '../engine/scoring'
import type { BriefingLine, Mission, QueryOutcome, QueryResult, SqlRunner, Story, TableDoc } from '../engine/types'
import { byId, copyText, esc, formatXp } from './dom'
import { createEditor, insertAtCursor, setEditorTables, setEditorText } from './editor'
import { renderErd } from './erd'
import { icons, starRow } from './icons'
import { renderResults, renderRow } from './results'

type Drawer = 'stories' | 'schema' | 'notebook' | 'achievements'

export class App {
  private progress: Progress
  private missionId: string
  private editor!: EditorView
  private busy = false
  private dbReady = false
  private confirmingReset = false
  private schemaView: 'list' | 'diagram' = 'list'
  private readonly expected = new Map<string, QueryResult>()
  private draftTimer: ReturnType<typeof setTimeout> | undefined

  constructor(
    private readonly story: Story,
    private readonly stories: Story[],
    private readonly db: SqlRunner,
    private readonly store: ProgressStore,
  ) {
    this.progress = store.load(story.id)
    this.missionId = currentMissionId(story, this.progress)
  }

  mount(): void {
    byId('logo').innerHTML = icons.logo
    byId('story-title').textContent = this.story.title
    this.editor = createEditor(byId('editor'), this.story.schema, {
      onRun: () => void this.run(),
      onSubmit: () => void this.submit(),
      onChange: (sql) => this.queueDraft(sql),
    })

    byId('btn-run').addEventListener('click', () => void this.run())
    byId('btn-submit').addEventListener('click', () => void this.submit())
    byId('btn-hint').addEventListener('click', () => this.hint())
    document.querySelectorAll<HTMLButtonElement>('[data-drawer]').forEach((b) =>
      b.addEventListener('click', () => this.openDrawer(b.dataset.drawer as Drawer)),
    )
    byId('rail').addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-mission]')
      if (btn && !btn.disabled) this.selectMission(btn.dataset.mission!)
    })
    byId('mission-top').addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-copy]')
      if (btn) void this.copyExample(btn)
    })
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeOverlay()
    })

    this.renderHeader()
    this.renderRail()
    this.selectMission(this.missionId)
    if (!this.progress.seenIntro) this.showIntro()
  }

  setDbStatus(status: 'loading' | 'ready' | 'restarting' | 'failed', detail = ''): void {
    this.dbReady = status === 'ready'
    const text = {
      loading: 'Ligando o Postgres…',
      ready: 'Postgres pronto',
      restarting: 'Reiniciando o Postgres…',
      failed: 'O Postgres não carregou',
    }[status]
    byId('db-status').innerHTML = `<span class="dot ${status === 'ready' ? 'ready' : 'loading'}"></span>${esc(text)}`
    if (status === 'failed') {
      this.showFeedback('bad', 'O banco não carregou', [detail || 'Recarregue a página para tentar de novo.'])
    }
    this.renderActions()
  }

  // Rendering ---------------------------------------------------------------

  private get mission(): Mission {
    return findMission(this.story, this.missionId)!.mission
  }

  private renderHeader(): void {
    const xp = this.progress.xp
    const ranks = this.story.ranks
    const rank = rankFor(xp, ranks)
    const next = nextRank(xp, ranks)
    byId('rank').innerHTML = `
      <div class="rank-line"><b>${esc(rank.title)}</b><span>${formatXp(xp)} XP</span></div>
      <div class="xpbar" role="progressbar" aria-label="Progresso até o próximo cargo" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(rankProgress(xp, ranks) * 100)}"><i style="width:${(rankProgress(xp, ranks) * 100).toFixed(1)}%"></i></div>
      <div class="rank-line"><small>${next ? `Próximo: ${esc(next.title)}` : 'Cargo máximo'}</small><small>${next ? `faltam ${formatXp(next.minXp - xp)}` : ''}</small></div>`
    byId('tool-stories').innerHTML = `${icons.folder} Histórias`
    byId('tool-schema').innerHTML = `${icons.table} Tabelas`
    byId('tool-notebook').innerHTML = `${icons.notebook} Caderno <span class="count">${this.progress.clues.length}</span>`
    byId('tool-achievements').innerHTML = `${icons.medal} Conquistas <span class="count">${Object.keys(this.progress.achievements).length}/${ACHIEVEMENTS.length}</span>`
  }

  private renderRail(): void {
    const chapters = this.story.chapters
      .map((chapter) => {
        const items = chapter.missions
          .map((m, i) => {
            const p = missionProgress(this.progress, m.id)
            const unlocked = isUnlocked(this.story, this.progress, m.id)
            const cls = ['mission-btn', p.solved ? 'solved' : '', m.boss ? 'boss' : ''].join(' ')
            const sub = p.solved
              ? `<span class="stars" aria-label="${p.stars} de 3 estrelas">${starRow(p.stars)}</span>`
              : unlocked
                ? ''
                : icons.lock
            return `<li><button type="button" class="${cls}" data-mission="${esc(m.id)}" ${unlocked ? '' : 'disabled'} aria-current="${m.id === this.missionId}">
              <span class="mission-num">${m.boss ? '★' : i + 1}</span>
              <span class="mission-name">${esc(m.title)}<small>${esc(m.concepts.join(' · '))}</small></span>
              ${sub}
            </button></li>`
          })
          .join('')
        const current = chapter.missions.some((m) => m.id === this.missionId)
        const solved = chapter.missions.filter((m) => missionProgress(this.progress, m.id).solved).length
        const stars = chapter.missions.reduce((sum, m) => sum + missionProgress(this.progress, m.id).stars, 0)
        return `<details class="chapter" ${current ? 'open' : ''}>
          <summary class="chapter-head"><small>Capítulo ${chapter.number} · ${solved}/${chapter.missions.length}${
            stars ? ` · ${stars}★` : ''
          }</small><h2>${esc(chapter.title)}</h2></summary>
          <ol class="missions">${items}</ol>
        </details>`
      })
      .join('')
    const upcoming = this.story.upcoming
    byId('rail').innerHTML = `${chapters}${
      upcoming
        ? `<div class="next-chapter"><b>Capítulo ${upcoming.number} · ${esc(upcoming.title)}</b><br />${esc(upcoming.concepts)}. Em breve.</div>`
        : ''
    }`
  }

  private briefingHtml(lines: BriefingLine[]): string {
    return lines
      .map((line) => {
        const c = this.story.characters.find((ch) => ch.id === line.from)
        return `<div class="line">
          <span class="avatar" style="background:color-mix(in srgb, ${esc(c?.color ?? '#888')} 30%, var(--paper))" aria-hidden="true">${esc(c?.initials ?? '?')}</span>
          <div class="bubble"><b>De: ${esc(c ? `${c.name} (${c.role})` : line.from)}</b>${esc(line.text)}</div>
        </div>`
      })
      .join('')
  }

  private renderMissionTop(): void {
    const m = this.mission
    const p = missionProgress(this.progress, m.id)
    const firstVisit = p.attempts === 0 && !p.solved && p.hintsUsed === 0
    byId('mission-top').innerHTML = `
      <div class="mission-head">
        <h1>${esc(m.title)}</h1>
        <div class="tags">${m.boss ? '<span class="tag boss">Missão final · sem dicas</span>' : ''}${
          isScriptMission(m) ? '<span class="tag">Script</span>' : ''
        }${m.concepts
          .map((c) => `<span class="tag">${esc(c)}</span>`)
          .join('')}<span class="tag">${m.xp} XP</span></div>
      </div>
      <div class="briefing">${this.briefingHtml(m.briefing)}</div>
      <div class="task"><small>Sua tarefa</small><p>${esc(m.task)}</p>${
        isScriptMission(m)
          ? `<p class="task-note">Missão de script: a correção confere como o banco ficou depois dos seus comandos. BEGIN, COMMIT e ROLLBACK funcionam normalmente, e tudo é desfeito ao final.${
              m.idempotent ? ' Ao enviar, seu script roda duas vezes seguidas: o resultado precisa ser o mesmo.' : ''
            }</p>`
          : ''
      }</div>
      ${m.diagram ? `<div class="diagram-card"><small>Modelo</small>${renderErd(m.diagram, `Diagrama do modelo da missão ${m.title}`)}</div>` : ''}
      <details class="lesson" ${firstVisit ? 'open' : ''}>
        <summary>Conceito: ${esc(m.lesson.title)}</summary>
        <p>${esc(m.lesson.body)}</p>
        <pre><code>${esc(m.lesson.example)}</code></pre>
        <div class="copy-row"><button type="button" class="link-btn" data-copy="example">Copiar exemplo</button></div>
      </details>`
  }

  private renderHints(): void {
    const m = this.mission
    const used = missionProgress(this.progress, m.id).hintsUsed
    byId('hints').innerHTML = m.hints
      .slice(0, used)
      .map((h, i) => `<div class="hint"><b>Dica ${i + 1}.</b> ${this.inlineCode(h)}</div>`)
      .join('')
    this.renderActions()
  }

  private renderActions(): void {
    const m = this.mission
    const p = missionProgress(this.progress, m.id)
    const hintBtn = byId<HTMLButtonElement>('btn-hint')
    const left = m.hints.length - p.hintsUsed
    if (m.hints.length === 0) {
      hintBtn.hidden = true
    } else {
      hintBtn.hidden = false
      hintBtn.disabled = left === 0 || p.solved
      hintBtn.innerHTML =
        left === 0
          ? `${icons.bulb} Sem mais dicas`
          : `${icons.bulb} Dica <span class="hint-cost">${p.solved ? '' : `−${hintCost(m.xp, p.hintsUsed)} XP · `}${left} restante${left === 1 ? '' : 's'}</span>`
    }
    byId<HTMLButtonElement>('btn-run').disabled = this.busy
    byId<HTMLButtonElement>('btn-submit').disabled = this.busy
  }

  /** Renders text where SQL after a colon or a full statement shows as code. */
  private inlineCode(text: string): string {
    if (/^(SELECT|WITH)\b/i.test(text)) return `<code>${esc(text)}</code>`
    return esc(text).replace(/(&#39;[^&]*?&#39;|\b[a-z_]+\s*(?:=|&gt;=|&lt;|&gt;|IS NULL|IN|BETWEEN|ILIKE)[^.,]*)/g, '<code>$1</code>')
  }

  private showFeedback(kind: 'good' | 'bad' | 'info', title: string, lines: string[], extraHtml = ''): void {
    byId('feedback').innerHTML = `<div class="feedback ${kind}"><strong>${esc(title)}</strong>${lines
      .map((l) => `<p>${esc(l)}</p>`)
      .join('')}${extraHtml}</div>`
  }

  private clearOutput(): void {
    byId('feedback').innerHTML = ''
    byId('results').innerHTML = ''
  }

  // Actions -------------------------------------------------------------------

  selectMission(id: string): void {
    if (!isUnlocked(this.story, this.progress, id)) return
    this.missionId = id
    const p = missionProgress(this.progress, id)
    setEditorText(this.editor, p.draft ?? p.bestSql ?? this.mission.starterSql ?? '')
    setEditorTables(this.editor, this.availableTables())
    this.renderRail()
    this.renderMissionTop()
    this.renderHints()
    this.clearOutput()
    if (p.solved) {
      this.showFeedback('info', 'Missão resolvida', ['Você pode refazer à vontade: o XP já está garantido e a melhor resposta fica salva.'])
    }
  }

  private queueDraft(sql: string): void {
    clearTimeout(this.draftTimer)
    const id = this.missionId
    this.draftTimer = setTimeout(() => this.commit(saveDraft(this.progress, id, sql)), 400)
  }

  private commit(progress: Progress): void {
    this.progress = progress
    this.store.save(progress)
  }

  private sql(): string {
    return this.editor.state.doc.toString()
  }

  private async execute(sql: string, purpose: 'run' | 'submit' = 'run'): Promise<QueryOutcome | null> {
    if (this.busy) return null
    closeCompletion(this.editor)
    if (!sql.trim()) {
      this.showFeedback('info', 'Editor vazio', ['Escreva uma consulta antes de executar.'])
      return null
    }
    this.busy = true
    this.renderActions()
    if (!this.dbReady) this.showFeedback('info', 'Aguarde', ['O Postgres ainda está carregando. A consulta roda assim que ele ficar pronto.'])
    try {
      const outcome = await this.db.run(sql, runOptionsFor(this.mission, purpose === 'submit' ? 'attempt' : 'reference'))
      const update = recordQuery(this.progress, outcome.ok)
      this.commit(update.progress)
      this.announce(update.events)
      if (outcome.ok) {
        byId('results').innerHTML = renderResults(outcome.result, outcome.log)
        if (outcome.notices.length > 0) this.showFeedback('info', 'Atenção', outcome.notices)
      } else {
        byId('results').innerHTML = ''
        const friendly = explainError(outcome.error)
        this.showFeedback(
          'bad',
          'O Postgres recusou a consulta',
          friendly ? [friendly] : [],
          `<p><code>${esc(outcome.error.message)}</code></p>`,
        )
      }
      return outcome
    } finally {
      this.busy = false
      this.renderActions()
    }
  }

  private async run(): Promise<void> {
    const outcome = await this.execute(this.sql())
    if (outcome?.ok && outcome.notices.length === 0) byId('feedback').innerHTML = ''
  }

  private async expectedFor(mission: Mission): Promise<QueryResult | null> {
    const cached = this.expected.get(mission.id)
    if (cached) return cached
    const out = await this.db.run(mission.solution, runOptionsFor(mission, 'reference'))
    if (!out.ok) return null
    const expected = expectedOf(mission, out)
    if (!expected) return null
    this.expected.set(mission.id, expected)
    return expected
  }

  private async submit(): Promise<void> {
    const mission = this.mission
    const sql = this.sql()
    const outcome = await this.execute(sql, 'submit')
    if (!outcome || !outcome.ok) return

    const patternOnly = isScriptMission(mission) && mission.check.verifyPattern !== undefined
    const expected = patternOnly ? undefined : await this.expectedFor(mission)
    if (!patternOnly && !expected) {
      this.showFeedback('bad', 'Não consegui corrigir agora', ['Tente enviar de novo em instantes.'])
      return
    }

    const verdict = grade(mission, expected ?? undefined, outcome)
    if (!verdict.correct) {
      this.commit(recordWrongAnswer(this.progress, mission.id))
      const samples = [
        verdict.sampleExtra ? `<p>Exemplo de linha que sobra: <code>${esc(renderRow(verdict.sampleExtra))}</code></p>` : '',
        verdict.sampleMissing ? `<p>Exemplo de linha que falta: <code>${esc(renderRow(verdict.sampleMissing))}</code></p>` : '',
      ].join('')
      this.showFeedback('bad', 'Ainda não', verdict.messages, samples)
      this.renderRail()
      return
    }

    const update = recordCorrectAnswer(this.progress, this.story, mission.id, sql)
    this.commit(update.progress)
    this.renderHeader()
    this.renderRail()
    this.renderActions()
    if (update.events.length === 0) {
      this.showFeedback('good', 'Certo de novo', ['Resposta salva como a sua melhor versão.'])
      return
    }
    this.showFeedback('good', 'Resposta certa', ['A pista foi para o seu caderno.'])
    this.showSuccess(mission, update.events)
  }

  private hint(): void {
    const before = missionProgress(this.progress, this.missionId).hintsUsed
    this.commit(revealHint(this.progress, this.mission))
    if (missionProgress(this.progress, this.missionId).hintsUsed > before) this.renderHints()
  }

  private async copyExample(btn: HTMLButtonElement): Promise<void> {
    const ok = await copyText(this.mission.lesson.example)
    btn.textContent = ok ? 'Copiado' : 'Não deu para copiar'
    setTimeout(() => (btn.textContent = 'Copiar exemplo'), 1500)
  }

  // Overlays ----------------------------------------------------------------

  private announce(events: GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'achievement') {
        const a = ACHIEVEMENTS.find((x) => x.id === e.id)
        if (a) this.toast(`Conquista: <b>${esc(a.title)}</b> · ${esc(a.description)}`)
      }
    }
    if (events.some((e) => e.type === 'achievement')) this.renderHeader()
  }

  private toast(html: string): void {
    const el = document.createElement('div')
    el.className = 'toast'
    el.innerHTML = html
    byId('toasts').append(el)
    setTimeout(() => el.remove(), 4200)
  }

  private closeOverlay(): void {
    this.confirmingReset = false
    byId('overlay').innerHTML = ''
  }

  private openModal(html: string, onReady: (root: HTMLElement) => void): void {
    const overlay = byId('overlay')
    overlay.innerHTML = `<div class="scrim"></div><div class="modal" role="dialog" aria-modal="true"><div class="modal-card">${html}</div></div>`
    onReady(overlay)
    overlay.querySelector<HTMLElement>('.modal-actions .btn.primary, .modal-actions .btn')?.focus()
  }

  private showIntro(): void {
    const chapter = this.story.chapters[0]!
    this.openModal(
      `<div class="modal-top"><small>Capítulo ${chapter.number}</small><h2>${esc(this.story.title)}</h2></div>
       <div class="modal-body">
         <p>${esc(chapter.synopsis)}</p>
         <p>Cada missão pede uma consulta. Acertou, ganha XP e uma pista para o caderno. Dicas ajudam, mas custam XP e estrelas.</p>
         <p>O banco é um Postgres de verdade rodando no seu navegador. Pode errar à vontade: toda consulta é desfeita logo depois.</p>
         <div class="modal-actions"><button class="btn primary" type="button" data-start>Começar o expediente</button></div>
       </div>`,
      (root) =>
        root.querySelector('[data-start]')?.addEventListener('click', () => {
          this.commit({ ...this.progress, seenIntro: true })
          this.closeOverlay()
          this.editor.focus()
        }),
    )
  }

  private showSuccess(mission: Mission, events: GameEvent[]): void {
    const p = missionProgress(this.progress, mission.id)
    const xp = events.find((e) => e.type === 'xp')
    const rankUp = events.find((e) => e.type === 'rank-up')
    const achievements = events.flatMap((e) => (e.type === 'achievement' ? [ACHIEVEMENTS.find((a) => a.id === e.id)!] : []))
    const chapterDone = events.find((e) => e.type === 'chapter-complete')
    const found = findMission(this.story, mission.id)!
    const next = found.chapter.missions[found.index + 1]

    const rewards = [
      xp && xp.type === 'xp' ? `<span class="reward xp">+${xp.amount} XP</span>` : '',
      rankUp && rankUp.type === 'rank-up' ? `<span class="reward rank">Promoção: ${esc(rankUp.rank.title)}</span>` : '',
      ...achievements.map((a) => `<span class="reward badge">${esc(a.title)}</span>`),
    ].join('')

    this.openModal(
      `<div class="modal-top"><small>${mission.boss ? 'Missão final concluída' : 'Missão concluída'}</small><h2>${esc(mission.title)}</h2>
        <div class="stamp">${mission.boss ? 'Caso avança' : 'Resolvido'}</div>
        <div class="big-stars" aria-label="${p.stars} de 3 estrelas">${starRow(p.stars)}</div></div>
       <div class="modal-body">
         <div class="reward-row">${rewards}</div>
         <div class="clue-card"><small>Nova pista no caderno</small><h3>${esc(mission.clue.title)}</h3><p>${esc(mission.clue.body)}</p></div>
         <div class="modal-actions">
           <button class="btn" type="button" data-stay>Ficar aqui</button>
           ${
             chapterDone
               ? '<button class="btn primary" type="button" data-epilogue>Encerrar o dia</button>'
               : next
                 ? '<button class="btn primary" type="button" data-next>Próxima missão</button>'
                 : ''
           }
         </div>
       </div>`,
      (root) => {
        root.querySelector('[data-stay]')?.addEventListener('click', () => this.closeOverlay())
        root.querySelector('[data-next]')?.addEventListener('click', () => {
          this.closeOverlay()
          if (next) this.selectMission(next.id)
          this.editor.focus()
        })
        root.querySelector('[data-epilogue]')?.addEventListener('click', () => this.showEpilogue(found.chapter.id))
      },
    )
  }

  private showEpilogue(chapterId: string): void {
    const chapter = this.story.chapters.find((c) => c.id === chapterId)!
    const stars = chapter.missions.reduce((sum, m) => sum + missionProgress(this.progress, m.id).stars, 0)
    const next = this.story.chapters[this.story.chapters.indexOf(chapter) + 1]
    const upcoming = this.story.upcoming
    this.openModal(
      `<div class="modal-top"><small>Fim do capítulo ${chapter.number}</small><h2>${esc(chapter.title)}</h2></div>
       <div class="modal-body">
         <div class="intro-lines briefing">${this.briefingHtml(chapter.epilogue)}</div>
         <div class="reward-row"><span class="reward">${stars} de ${chapter.missions.length * 3} estrelas</span><span class="reward rank">${esc(rankFor(this.progress.xp, this.story.ranks).title)}</span></div>
         ${
           next
             ? `<p>Próximo: capítulo ${next.number}, ${esc(next.title)}. ${esc(next.synopsis)}</p>`
             : upcoming
               ? `<p>O capítulo ${upcoming.number} (${esc(upcoming.concepts)}) está sendo escrito. Até lá, refaça missões para buscar 3 estrelas.</p>`
               : `<p>${esc(this.story.ending ?? 'Fim da história, por enquanto.')}</p>`
         }
         <div class="modal-actions">
           <button class="btn${next ? '' : ' primary'}" type="button" data-close>Fechar</button>
           ${next ? `<button class="btn primary" type="button" data-next-chapter>Começar o capítulo ${next.number}</button>` : ''}
         </div>
       </div>`,
      (root) => {
        root.querySelector('[data-close]')?.addEventListener('click', () => this.closeOverlay())
        root.querySelector('[data-next-chapter]')?.addEventListener('click', () => {
          this.closeOverlay()
          if (next) this.selectMission(next.missions[0]!.id)
          window.scrollTo({ top: 0 })
          this.editor.focus()
        })
      },
    )
  }

  private openDrawer(kind: Drawer): void {
    const titles: Record<Drawer, string> = {
      stories: 'Histórias',
      schema: 'Tabelas',
      notebook: 'Caderno',
      achievements: 'Conquistas',
    }
    const body =
      kind === 'stories'
        ? this.storiesHtml()
        : kind === 'schema'
          ? this.schemaHtml()
          : kind === 'notebook'
            ? this.notebookHtml()
            : this.achievementsHtml()
    byId('overlay').innerHTML = `<div class="scrim" data-close></div>
      <aside class="drawer${kind === 'schema' && this.schemaView === 'diagram' ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(titles[kind])}">
        <div class="drawer-head"><h2>${esc(titles[kind])}</h2><button class="close" type="button" data-close aria-label="Fechar">×</button></div>
        <div class="drawer-body">${body}</div>
      </aside>`
    const overlay = byId('overlay')
    overlay.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', () => this.closeOverlay()))
    overlay.querySelector<HTMLElement>('.close')?.focus()
    overlay.querySelector('.story-card.current')?.addEventListener('click', (e) => {
      e.preventDefault()
      this.closeOverlay()
    })
    overlay.querySelectorAll<HTMLButtonElement>('[data-insert]').forEach((b) =>
      b.addEventListener('click', () => {
        insertAtCursor(this.editor, b.dataset.insert!)
        this.closeOverlay()
      }),
    )
    overlay.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) =>
      b.addEventListener('click', () => {
        this.schemaView = b.dataset.view === 'diagram' ? 'diagram' : 'list'
        this.openDrawer('schema')
      }),
    )
    overlay.querySelector('[data-reset]')?.addEventListener('click', () => {
      this.confirmingReset = true
      this.openDrawerKeepingState('achievements')
    })
    overlay.querySelector('[data-reset-cancel]')?.addEventListener('click', () => {
      this.confirmingReset = false
      this.openDrawerKeepingState('achievements')
    })
    overlay.querySelector('[data-reset-confirm]')?.addEventListener('click', () => this.resetProgress())
  }

  private openDrawerKeepingState(kind: Drawer): void {
    const keep = this.confirmingReset
    this.openDrawer(kind)
    this.confirmingReset = keep
  }

  private storiesHtml(): string {
    return this.stories
      .map((story) => {
        const progress = story.id === this.story.id ? this.progress : this.store.load(story.id)
        const missions = story.chapters.flatMap((c) => c.missions)
        const solved = missions.filter((m) => missionProgress(progress, m.id).solved).length
        const current = story.id === this.story.id
        return `<a class="story-card${current ? ' current' : ''}" href="#${esc(story.id)}" ${current ? 'aria-current="true"' : ''}>
          <small>${current ? 'Jogando agora' : `${story.chapters.length} capítulo${story.chapters.length === 1 ? '' : 's'}`}</small>
          <h3>${esc(story.title)}</h3>
          <p>${esc(story.tagline)}</p>
          <span class="story-progress">${solved}/${missions.length} missões · ${formatXp(progress.xp)} XP</span>
        </a>`
      })
      .join('')
  }

  /** Story tables plus the tables this mission adds, without repeats. */
  private availableTables(): TableDoc[] {
    const extra = this.mission.tables ?? []
    const names = new Set(extra.map((t) => t.name))
    return [...this.story.schema.filter((t) => !names.has(t.name)), ...extra]
  }

  private schemaHtml(): string {
    const tables = this.availableTables()
    const toggle = `<div class="view-toggle" role="group" aria-label="Como mostrar as tabelas">
      <button type="button" data-view="list" aria-pressed="${this.schemaView === 'list'}">Lista</button>
      <button type="button" data-view="diagram" aria-pressed="${this.schemaView === 'diagram'}">Diagrama</button>
    </div>`
    if (this.schemaView === 'diagram') {
      return `${toggle}${renderErd(tables)}<p>As linhas ligam cada chave estrangeira (FK) à chave primária (PK) que ela referencia.</p>`
    }
    return `${toggle}<p>Toque no nome de uma tabela ou coluna para inserir no editor.</p>${tables
      .map(
        (t) => `<details class="table-doc">
          <summary><b>${esc(t.name)}</b><span>${esc(t.description)}</span></summary>
          <ul class="cols">
            <li class="col"><button type="button" data-insert="${esc(t.name)}">${esc(t.name)}</button><em>tabela</em></li>
            ${t.columns
              .map(
                (c) =>
                  `<li class="col"><button type="button" data-insert="${esc(c.name)}">${esc(c.name)}</button><em>${esc(
                    [c.primaryKey ? 'PK' : '', c.references ? `FK → ${c.references}` : '', c.type].filter(Boolean).join(' · '),
                  )}</em><span>${esc(c.description)}</span></li>`,
              )
              .join('')}
          </ul>
        </details>`,
      )
      .join('')}`
  }

  private notebookHtml(): string {
    if (this.progress.clues.length === 0) {
      return '<p>Nenhuma pista ainda. Cada missão resolvida acrescenta uma aqui.</p>'
    }
    return this.progress.clues
      .map((id, i) => {
        const found = findMission(this.story, id)
        if (!found) return ''
        return `<div class="clue-card"><small>Pista ${i + 1} · ${esc(found.mission.title)}</small><h3>${esc(found.mission.clue.title)}</h3><p>${esc(found.mission.clue.body)}</p></div>`
      })
      .join('')
  }

  private achievementsHtml(): string {
    const list = ACHIEVEMENTS.map((a) => {
      const at = this.progress.achievements[a.id]
      return `<div class="ach ${at ? 'unlocked' : 'locked'}"><span class="medal">${icons.medal}</span><div><b>${esc(a.title)}</b><span>${esc(a.description)}</span></div></div>`
    }).join('')
    const s = this.progress.stats
    const reset = this.confirmingReset
      ? `<div class="confirm"><b>Apagar todo o progresso desta história?</b><span>XP, estrelas, pistas e conquistas voltam a zero. Não dá para desfazer.</span>
          <div class="modal-actions"><button class="btn" type="button" data-reset-cancel>Cancelar</button><button class="btn danger" type="button" data-reset-confirm>Apagar progresso</button></div></div>`
      : `<button class="btn danger" type="button" data-reset>${icons.reset} Recomeçar a história</button>`
    return `${list}
      <p>${s.queriesRun} consultas rodadas · ${s.queryErrors} com erro</p>
      ${reset}`
  }

  private resetProgress(): void {
    this.store.reset(this.story.id)
    this.progress = this.store.load(this.story.id)
    this.confirmingReset = false
    this.closeOverlay()
    this.renderHeader()
    this.selectMission(currentMissionId(this.story, this.progress))
    this.showIntro()
  }
}
