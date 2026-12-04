# Roadmap

## Done: O Caso Jacarandá

| Chapter | Topic | Status |
|---|---|---|
| 1 · Primeiro dia | SELECT, WHERE, ORDER BY, LIMIT, BETWEEN, IN, LIKE/ILIKE, NULL, DISTINCT | done |
| 2 · O padrão | Aggregates, GROUP BY, HAVING, EXTRACT, COUNT(DISTINCT) | done |
| 3 · Siga o dinheiro | INNER/LEFT JOIN, anti-join, self join | done |
| 4 · A rede | Subqueries, EXISTS/NOT EXISTS, CTEs, intervals | done |
| 5 · Linha do tempo | Window functions: ROW_NUMBER, RANK, LAG, running totals, PARTITION BY | done |
| 6 · O insider | Recursive CTEs over the money chain | done |
| 7 · Fechando o cerco | UPDATE inside transactions, constraints, indexes, EXPLAIN | done |

## Done: Safra de Dados (data warehouse, ETL and modelling)

| Chapter | Topic | Status |
|---|---|---|
| 1 · Conhecendo as fontes | Profiling: UNION ALL, NULL vs blank, FILTER, normalization, regex, CASE, dirty keys | done |
| 2 · Limpeza | Staging with CREATE TABLE AS, to_date, to_timestamp, Brazilian numbers, business rules, canonical keys | done |
| 3 · Modelagem | Grain, business vs surrogate keys, star schema DDL from an ERD, generate_series date dimension | done |
| 4 · Primeira carga | INSERT … SELECT, key lookups, DISTINCT ON, quarantine, ON CONFLICT | done |
| 5 · Carga incremental | Watermarks, MERGE, idempotent loads in a transaction | done |
| 6 · Histórico | Slowly changing dimension type 2, IS DISTINCT FROM, partial unique index, as-of joins | done |
| 7 · Fechamento | date_trunc, FULL OUTER JOIN reconciliation, duplicate detection with a date window, views, materialized views | done |

**Premise:** a grain trading company builds its first data warehouse. Data arrives dirty from three
systems (weighbridge, contracts, finance) and the player builds the loads until the board report
matches finance.

**Topics**
- Staging tables and cleaning: `TRIM`, `NULLIF`, `COALESCE`, regex, type casts
- `INSERT … SELECT`, upserts with `ON CONFLICT`, `MERGE`
- Deduplication with `ROW_NUMBER()`
- Incremental loads with a watermark
- Slowly changing dimension type 2
- Reconciliation: counts and sums between source and target
- Modelling: write `CREATE TABLE` with PKs, FKs and constraints from an ERD

**Engine support**
- Script missions: the player writes several statements (DDL/DML); grading runs a verification
  query after the script, inside the same always-rolled-back transaction.
- Player transactions (`BEGIN`/`COMMIT`/`ROLLBACK`/savepoints) emulated with savepoints.
- Pattern checks on the verification output (for example `EXPLAIN` plans).
- Structure checks through `information_schema` and `pg_constraint`.
- Mission setup SQL (the state a chapter starts from) and run-twice idempotency checks.
- Story picker (`#story-id` in the URL), per-story progress and career ladders.

## Cross-cutting: ERD view (done)

- The Tabelas drawer shows the schema as a list or as an entity-relationship diagram, built from
  the keys documented in each story.
- Missions can show a model diagram in the briefing and add their own tables (autocomplete included).
- Possible improvement: route edges around boxes instead of behind them.

## Later

- **SQL Server track** (CDC, change tracking and other engine-specific features). Postponed: it
  needs a real SQL Server, so it waits for a backend runner (ephemeral SQL Server 2022 containers
  behind the `SqlRunner` interface) in the product phase.
- **Product phase:** accounts, server-side progress (`ProgressStore` over an API), leaderboards.
