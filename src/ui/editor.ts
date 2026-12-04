import { indentWithTab } from '@codemirror/commands'
import { PostgreSQL, sql } from '@codemirror/lang-sql'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { Compartment, EditorState, Prec } from '@codemirror/state'
import { EditorView, keymap, placeholder } from '@codemirror/view'
import { tags as t } from '@lezer/highlight'
import { basicSetup } from 'codemirror'
import type { TableDoc } from '../engine/types'

export interface EditorHandlers {
  onRun: () => void
  onSubmit: () => void
  onChange: (sql: string) => void
}

const theme = EditorView.theme({
  '&': { backgroundColor: 'var(--paper)', color: 'var(--ink)' },
  '.cm-content': { fontFamily: 'var(--font-mono)', padding: '12px 0', caretColor: 'var(--ink)' },
  '.cm-gutters': { backgroundColor: 'var(--paper)', color: 'var(--muted)', border: 'none' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--paper-2)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
    backgroundColor: 'var(--blue-bg) !important',
  },
  '.cm-cursor': { borderLeftColor: 'var(--ink)' },
  '.cm-tooltip': { backgroundColor: 'var(--paper)', border: '1px solid var(--line)', color: 'var(--ink)' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: 'var(--ink)', color: 'var(--on-accent)' },
  '.cm-placeholder': { color: 'var(--muted)' },
})

const highlight = HighlightStyle.define([
  { tag: t.keyword, color: 'var(--blue)', fontWeight: '600' },
  { tag: [t.string, t.special(t.string)], color: 'var(--mint)' },
  { tag: [t.number, t.bool, t.null], color: 'var(--stamp)' },
  { tag: t.comment, color: 'var(--muted)', fontStyle: 'italic' },
  { tag: [t.operator, t.punctuation], color: 'var(--muted)' },
  { tag: [t.typeName, t.standard(t.name)], color: 'var(--star)' },
])

const language = new Compartment()

function sqlFor(tables: TableDoc[]) {
  const completionSchema = Object.fromEntries(tables.map((table) => [table.name, table.columns.map((c) => c.name)]))
  return sql({ dialect: PostgreSQL, schema: completionSchema, upperCaseKeywords: true })
}

/** Swaps the tables offered by autocomplete, e.g. when a mission adds staging tables. */
export function setEditorTables(view: EditorView, tables: TableDoc[]): void {
  view.dispatch({ effects: language.reconfigure(sqlFor(tables)) })
}

/** Creates the SQL editor with schema-aware autocomplete and run/submit shortcuts. */
export function createEditor(parent: HTMLElement, schema: TableDoc[], handlers: EditorHandlers): EditorView {
  const shortcuts = Prec.highest(
    keymap.of([
      { key: 'Mod-Shift-Enter', run: () => (handlers.onSubmit(), true) },
      { key: 'Mod-Enter', run: () => (handlers.onRun(), true) },
    ]),
  )

  return new EditorView({
    parent,
    state: EditorState.create({
      doc: '',
      extensions: [
        shortcuts,
        basicSetup,
        keymap.of([indentWithTab]),
        language.of(sqlFor(schema)),
        syntaxHighlighting(highlight),
        theme,
        placeholder('Escreva sua consulta aqui. Ctrl+Enter executa.'),
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ 'aria-label': 'Editor de SQL' }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) handlers.onChange(update.state.doc.toString())
        }),
      ],
    }),
  })
}

export function setEditorText(view: EditorView, text: string): void {
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, selection: { anchor: text.length } })
}

export function insertAtCursor(view: EditorView, text: string): void {
  const { from, to } = view.state.selection.main
  view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length } })
  view.focus()
}
