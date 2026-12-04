import { describe, expect, it } from 'vitest'
import type { TableDoc } from '../../src/engine/types'
import { BOX_WIDTH, layoutErd, renderErd } from '../../src/ui/erd'

const table = (name: string, columns: TableDoc['columns']): TableDoc => ({ name, description: '', columns })

const star: TableDoc[] = [
  table('fact_sales', [
    { name: 'sale_id', type: 'text', description: '', primaryKey: true },
    { name: 'product_sk', type: 'integer', description: '', references: 'dim_product.product_sk' },
    { name: 'date_sk', type: 'integer', description: '', references: 'dim_date.date_sk' },
  ]),
  table('dim_product', [
    { name: 'product_sk', type: 'integer', description: '', primaryKey: true },
    { name: 'category_sk', type: 'integer', description: '', references: 'dim_category.category_sk' },
  ]),
  table('dim_category', [{ name: 'category_sk', type: 'integer', description: '', primaryKey: true }]),
  table('dim_date', [{ name: 'date_sk', type: 'integer', description: '', primaryKey: true }]),
]

describe('layoutErd', () => {
  it('puts referenced tables to the left of the tables that reference them', () => {
    const { boxes } = layoutErd(star)
    const level = Object.fromEntries(boxes.map((b) => [b.table.name, b.level]))
    expect(level).toEqual({ dim_category: 0, dim_date: 0, dim_product: 1, fact_sales: 2 })
  })

  it('stacks tables of the same level without overlapping', () => {
    const { boxes } = layoutErd(star)
    const left = boxes.filter((b) => b.level === 0).sort((a, b) => a.y - b.y)
    expect(left[1]!.y).toBeGreaterThanOrEqual(left[0]!.y + left[0]!.height)
  })

  it('draws one edge per foreign key, from the referencing row to the referenced row', () => {
    const { edges, boxes } = layoutErd(star)
    expect(edges).toHaveLength(3)
    const fact = boxes.find((b) => b.table.name === 'fact_sales')!
    const toDate = edges.find((e) => e.to.table === 'dim_date')!
    expect(toDate.from.x).toBe(fact.x)
    expect(toDate.to.x).toBe(BOX_WIDTH + 16)
  })

  it('ignores references to tables outside the diagram and survives cycles', () => {
    const lonely = [table('a', [{ name: 'b_id', type: 'int', description: '', references: 'b.id' }])]
    expect(layoutErd(lonely).edges).toHaveLength(0)
    const cycle = [
      table('a', [{ name: 'b_id', type: 'int', description: '', references: 'b.id' }]),
      table('b', [{ name: 'a_id', type: 'int', description: '', references: 'a.id' }]),
    ]
    expect(layoutErd(cycle).boxes).toHaveLength(2)
  })

  it('splits a crowded level into a grid', () => {
    const loose = Array.from({ length: 7 }, (_, i) => table(`t${i}`, [{ name: 'id', type: 'int', description: '' }]))
    const { boxes } = layoutErd(loose)
    const columns = new Set(boxes.map((b) => b.x))
    expect(columns.size).toBe(3)
    for (const x of columns) expect(boxes.filter((b) => b.x === x).length).toBeLessThanOrEqual(3)
  })

  it('sizes the canvas to fit every box', () => {
    const { boxes, width, height } = layoutErd(star)
    for (const b of boxes) {
      expect(b.x + BOX_WIDTH).toBeLessThanOrEqual(width)
      expect(b.y + b.height).toBeLessThanOrEqual(height)
    }
  })
})

describe('renderErd', () => {
  it('renders escaped names, key tags and edges', () => {
    const svg = renderErd([...star, table('odd<name>', [])])
    expect(svg).toContain('odd&lt;name&gt;')
    expect(svg.match(/class="erd-edge"/g)).toHaveLength(3)
    expect(svg).toContain('>PK<')
    expect(svg).toContain('>FK<')
  })

  it('renders nothing for no tables', () => {
    expect(renderErd([])).toBe('')
  })
})
