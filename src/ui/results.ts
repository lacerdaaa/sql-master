import type { QueryResult, SqlValue } from '../engine/types'
import { esc } from './dom'

const NUMERIC_TYPES = new Set([20, 21, 23, 700, 701, 1700])
const MAX_ROWS = 200

function cell(value: SqlValue, numeric: boolean): string {
  if (value === null) return '<td class="null">NULL</td>'
  const text = typeof value === 'object' ? JSON.stringify(value) : String(value)
  return `<td${numeric ? ' class="num"' : ''}>${esc(text)}</td>`
}

export function renderRow(values: SqlValue[]): string {
  return values.map((v) => (v === null ? 'NULL' : String(v))).join(' · ')
}

export function renderResults(result: QueryResult): string {
  if (result.columns.length === 0) {
    return `<div class="results"><div class="empty">Comando ${esc(result.command)} executado. Ele não devolve linhas, e foi desfeito em seguida.</div></div>`
  }
  const numeric = result.columns.map((c) => NUMERIC_TYPES.has(c.dataTypeId))
  const shown = result.rows.slice(0, MAX_ROWS)
  const count = result.rows.length
  const head = `<span>${count} ${count === 1 ? 'linha' : 'linhas'}${count > MAX_ROWS ? ` · mostrando as primeiras ${MAX_ROWS}` : ''}</span><span>${result.durationMs.toFixed(0)} ms</span>`
  const body =
    count === 0
      ? `<div class="empty">Nenhuma linha. A consulta rodou, mas nada passou pelo filtro.</div>`
      : `<div class="scroll"><table>
          <thead><tr>${result.columns.map((c) => `<th scope="col">${esc(c.name)}</th>`).join('')}</tr></thead>
          <tbody>${shown.map((row) => `<tr>${row.map((v, i) => cell(v, numeric[i]!)).join('')}</tr>`).join('')}</tbody>
        </table></div>`
  return `<div class="results"><div class="results-head">${head}</div>${body}</div>`
}
