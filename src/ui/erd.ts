import type { TableDoc } from '../engine/types'
import { esc } from './dom'

export const BOX_WIDTH = 248
const HEADER = 34
const ROW = 22
const PADDING_BOTTOM = 8
const GAP_X = 96
const GAP_Y = 28
const MARGIN = 16
const MAX_STACK = 3

export interface Box {
  table: TableDoc
  x: number
  y: number
  height: number
  level: number
}

export interface Edge {
  from: { table: string; column: string; x: number; y: number }
  to: { table: string; column: string; x: number; y: number }
}

export interface ErdLayout {
  boxes: Box[]
  edges: Edge[]
  width: number
  height: number
}

function target(ref: string): { table: string; column: string } {
  const dot = ref.lastIndexOf('.')
  return { table: ref.slice(0, dot), column: ref.slice(dot + 1) }
}

/**
 * Lays tables out in columns: tables that reference nothing sit on the left,
 * and every table sits one column right of the deepest table it references.
 * In a star schema this puts the dimensions on the left and the facts on the right.
 */
export function layoutErd(tables: TableDoc[]): ErdLayout {
  const byName = new Map(tables.map((t) => [t.name, t]))
  const levels = new Map<string, number>()

  const levelOf = (name: string, visiting: Set<string>): number => {
    const known = levels.get(name)
    if (known !== undefined) return known
    if (visiting.has(name)) return 0
    visiting.add(name)
    const table = byName.get(name)!
    const targets = table.columns
      .filter((c) => c.references)
      .map((c) => target(c.references!).table)
      .filter((t) => t !== name && byName.has(t))
    const level = targets.length === 0 ? 0 : 1 + Math.max(...targets.map((t) => levelOf(t, visiting)))
    visiting.delete(name)
    levels.set(name, level)
    return level
  }
  for (const t of tables) levelOf(t.name, new Set())

  // Levels with many tables are split into sub-columns of at most MAX_STACK tables,
  // so loose tables (like raw exports without keys) form a grid instead of a tower.
  const maxLevel = Math.max(0, ...levels.values())
  const slots: { table: TableDoc; level: number; slot: number }[] = []
  let slot = 0
  for (let level = 0; level <= maxLevel; level++) {
    const inLevel = tables.filter((t) => levels.get(t.name) === level)
    const subColumns = Math.max(1, Math.ceil(inLevel.length / MAX_STACK))
    const perColumn = Math.ceil(inLevel.length / subColumns)
    inLevel.forEach((table, i) => slots.push({ table, level, slot: slot + Math.floor(i / perColumn) }))
    slot += subColumns
  }

  const boxes: Box[] = []
  const columnHeights: number[] = []
  for (const { table, level, slot: s } of slots) {
    const height = HEADER + table.columns.length * ROW + PADDING_BOTTOM
    const y = MARGIN + (columnHeights[s] ?? 0)
    boxes.push({ table, x: MARGIN + s * (BOX_WIDTH + GAP_X), y, height, level })
    columnHeights[s] = (columnHeights[s] ?? 0) + height + GAP_Y
  }

  const boxOf = new Map(boxes.map((b) => [b.table.name, b]))
  const rowY = (box: Box, column: string) => {
    const index = box.table.columns.findIndex((c) => c.name === column)
    return box.y + HEADER + Math.max(index, 0) * ROW + ROW / 2
  }

  const edges: Edge[] = []
  for (const box of boxes) {
    for (const column of box.table.columns) {
      if (!column.references) continue
      const ref = target(column.references)
      const to = boxOf.get(ref.table)
      if (!to) continue
      const leftward = to.x < box.x
      edges.push({
        from: { table: box.table.name, column: column.name, x: leftward ? box.x : box.x + BOX_WIDTH, y: rowY(box, column.name) },
        to: { table: ref.table, column: ref.column, x: leftward || to === box ? to.x + BOX_WIDTH : to.x, y: rowY(to, ref.column) },
      })
    }
  }

  const columnsUsed = Math.max(1, slot)
  return {
    boxes,
    edges,
    width: MARGIN * 2 + columnsUsed * BOX_WIDTH + (columnsUsed - 1) * GAP_X,
    height: MARGIN * 2 + Math.max(0, ...columnHeights.map((h) => h - GAP_Y)),
  }
}

function edgePath(edge: Edge): string {
  const { from, to } = edge
  if (from.x !== to.x) {
    const mid = (from.x + to.x) / 2
    return `M${from.x},${from.y} C${mid},${from.y} ${mid},${to.y} ${to.x},${to.y}`
  }
  // Same column: loop out to the right and back.
  const out = from.x + 40
  return `M${from.x},${from.y} C${out},${from.y} ${out},${to.y} ${to.x},${to.y}`
}

/** Draws the tables and their foreign keys as an SVG entity-relationship diagram. */
export function renderErd(tables: TableDoc[], label = 'Diagrama das tabelas'): string {
  if (tables.length === 0) return ''
  const layout = layoutErd(tables)
  const edges = layout.edges
    .map(
      (e) => `<path class="erd-edge" d="${edgePath(e)}"/>
        <circle class="erd-one" cx="${e.to.x}" cy="${e.to.y}" r="3.5"/>
        <path class="erd-many" d="M${e.from.x},${e.from.y - 6} L${e.from.x + (e.from.x > e.to.x ? -9 : 9)},${e.from.y} L${e.from.x},${e.from.y + 6}"/>`,
    )
    .join('')
  const boxes = layout.boxes
    .map((b) => {
      const rows = b.table.columns
        .map((c, i) => {
          const y = b.y + HEADER + i * ROW + ROW / 2 + 4
          const tag = c.primaryKey ? 'PK' : c.references ? 'FK' : ''
          return `${tag ? `<text class="erd-tag" x="${b.x + 10}" y="${y}">${tag}</text>` : ''}
            <text class="erd-col${c.primaryKey ? ' erd-pk' : ''}" x="${b.x + 36}" y="${y}">${esc(c.name)}</text>
            <text class="erd-type" x="${b.x + BOX_WIDTH - 10}" y="${y}" text-anchor="end">${esc(c.type)}</text>`
        })
        .join('')
      return `<g class="erd-table">
        <rect class="erd-box" x="${b.x}" y="${b.y}" width="${BOX_WIDTH}" height="${b.height}" rx="3"/>
        <rect class="erd-head" x="${b.x}" y="${b.y}" width="${BOX_WIDTH}" height="${HEADER}" rx="3"/>
        <text class="erd-name" x="${b.x + 10}" y="${b.y + 22}">${esc(b.table.name)}</text>
        ${rows}
      </g>`
    })
    .join('')
  return `<div class="erd scroll"><svg role="img" aria-label="${esc(label)}" width="${layout.width}" height="${layout.height}" viewBox="0 0 ${layout.width} ${layout.height}">${edges}${boxes}</svg></div>`
}
