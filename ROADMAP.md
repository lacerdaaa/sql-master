# Roadmap

## Now: O Caso Jacarandá

| Chapter | Topic | Status |
|---|---|---|
| 1 · Primeiro dia | SELECT, WHERE, ORDER BY, LIMIT, BETWEEN, IN, LIKE/ILIKE, NULL, DISTINCT | done |
| 2 · O padrão | Aggregates, GROUP BY, HAVING, EXTRACT, COUNT(DISTINCT) | done |
| 3 · Siga o dinheiro | INNER/LEFT JOIN, anti-join, self join | done |
| 4 · A rede | Subqueries, EXISTS/NOT EXISTS, CTEs, intervals | done |
| 5 · Linha do tempo | Window functions: ROW_NUMBER, RANK, LAG, running totals, PARTITION BY | done |
| 6 · O insider | Recursive CTEs over the money chain | done |
| 7 · Fechando o cerco | UPDATE inside transactions, constraints, indexes, EXPLAIN | done |

## Next: a data warehouse story (ETL and modelling)

Starts after the Jacarandá epilogue.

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

**Engine support** (shipped with Jacarandá chapter 7)
- Script missions: the player writes several statements (DDL/DML); grading runs a verification
  query after the script, inside the same always-rolled-back transaction.
- Player transactions (`BEGIN`/`COMMIT`/`ROLLBACK`/savepoints) emulated with savepoints.
- Pattern checks on the verification output (for example `EXPLAIN` plans).
- Structure checks through `information_schema` and `pg_constraint`.

## Cross-cutting: ERD view

- Render the current story schema as an entity-relationship diagram built from its foreign keys,
  as an alternative to the table list.
- Missions that show only the diagram, so reading it is part of solving them.

## Later

- **SQL Server track** (CDC, change tracking and other engine-specific features). Postponed: it
  needs a real SQL Server, so it waits for a backend runner (ephemeral SQL Server 2022 containers
  behind the `SqlRunner` interface) in the product phase.
- **Product phase:** accounts, server-side progress (`ProgressStore` over an API), leaderboards.
