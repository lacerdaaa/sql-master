# SQL Master

Story-driven, gamified SQL practice. You play a junior data analyst at a fictional digital bank and
uncover a fraud scheme one query at a time. Every query runs on a real PostgreSQL database
([PGlite](https://pglite.dev)) inside your browser — no server, no install.

**Play:** https://lacerdaaa.github.io/sql-master/

## Stories

Pick a story from **Histórias** in the header (or open `#jacaranda-bank` / `#safra`).

### O Caso Jacarandá (complete)

| Chapter | Topic | Status |
|---|---|---|
| 1 · Primeiro dia | SELECT, WHERE, ORDER BY, LIMIT, BETWEEN, IN, LIKE/ILIKE, NULL, DISTINCT | ✅ playable |
| 2 · O padrão | Aggregates, GROUP BY, HAVING, EXTRACT, COUNT(DISTINCT) | ✅ playable |
| 3 · Siga o dinheiro | INNER/LEFT JOIN, anti-join, self join | ✅ playable |
| 4 · A rede | Scalar and correlated subqueries, IN, EXISTS/NOT EXISTS, CTEs, intervals | ✅ playable |
| 5 · Linha do tempo | ROW_NUMBER, RANK, LAG, running totals, PARTITION BY, windows over GROUP BY | ✅ playable |
| 6 · O insider | Recursive CTEs: generated series, chains, trees, depth limits | ✅ playable |
| 7 · Fechando o cerco | UPDATE (… FROM, RETURNING), CREATE TABLE with constraints, transactions, INSERT … SELECT, indexes, EXPLAIN | ✅ playable |

### Safra de Dados

A grain trading company builds its first data warehouse from three dirty source systems.
All 7 chapters are playable: profiling, cleaning and staging, dimensional modelling, first load, incremental load, SCD type 2 history and reconciliation. See [ROADMAP.md](ROADMAP.md) for details.

## How it plays

- Each mission has a briefing, a task, a short lesson and up to three hints.
- **Grading compares result sets**, not SQL text: any correct query passes. Column names are
  ignored unless the mission asks for them, column order is flexible, and row order only matters
  when the mission asks for sorting. Wrong answers explain what differs (missing rows, extra rows,
  wrong column, wrong order).
- Every script runs inside a transaction that is always rolled back, so you can `DELETE` freely.
  Your own `BEGIN`/`COMMIT`/`ROLLBACK` work as usual: they are emulated with savepoints.
- Script missions (writes, DDL, indexes) are graded by a verification query that inspects the
  database after your script, or by a pattern on it, such as an `EXPLAIN` plan using an index.
- XP, stars (hints cost stars and XP), career ranks, achievements and a notebook of clues.
- The Tabelas drawer shows the schema as a list or as an entity-relationship diagram.

## Architecture

```
src/
  engine/   story-agnostic core: sandboxed runner, result checker, scoring, ranks,
            achievements, game rules, progress store interface
  db/       PGlite inside a Web Worker, with query timeout and restart
  stories/  story packs: schema + deterministic seed + chapters (missions, hints, clues)
  ui/       vanilla TypeScript UI with a CodeMirror 6 editor
```

- **Stories are data.** A new story is a new folder in `src/stories/` with its schema, a seeded
  data generator and chapters. The engine doesn't know about banks or fraud.
- **Progress lives behind `ProgressStore`.** Today it's `localStorage`; an API-backed store with
  accounts and leaderboards can implement the same interface.
- **The story data is generated deterministically** (seeded PRNG), and tests check every mission
  solution, hint and clue against it, so the narrative can't drift from the data.

## Development

```bash
npm install
npm run dev        # local dev server
npm test           # engine and story tests (runs real PGlite in Node)
npm run build      # typecheck + static build in dist/
```

Every push to `main` is tested, built and deployed to GitHub Pages by
`.github/workflows/deploy.yml`. Pull requests run tests and the build via `ci.yml`.

The build is fully static (`base: './'`), so `dist/` can be served from any static host.
First load downloads ~16 MB of Postgres WebAssembly; browsers cache it afterwards.
