/**
 * Cleaning rules for the Safra raw tables. Chapter 2 teaches them one by one;
 * the staging SQL built from them becomes the setup of later chapters.
 */

/** 'ga 2026 0012', 'GA20260012', ' GA-2026-0012 ' → 'GA-2026-0012'; NULL when it is not a contract number. */
export const contractKey = (col: string) =>
  `CASE WHEN regexp_replace(UPPER(${col}), '[^A-Z0-9]', '', 'g') ~ '^GA2026\\d{4}$' THEN 'GA-2026-' || RIGHT(regexp_replace(UPPER(${col}), '[^A-Z0-9]', '', 'g'), 4) END`

/** Dates written as 2026-03-04, 04/03/2026 or 20260304. */
export const parseDate = (col: string) =>
  `CASE WHEN ${col} ~ '^\\d{4}-\\d{2}-\\d{2}$' THEN to_date(${col}, 'YYYY-MM-DD') WHEN ${col} ~ '^\\d{2}/\\d{2}/\\d{4}$' THEN to_date(${col}, 'DD/MM/YYYY') WHEN ${col} ~ '^\\d{8}$' THEN to_date(${col}, 'YYYYMMDD') END`

/** Keeps digits, dots and commas; a comma means Brazilian format (dot for thousands). */
export const parseBrNumber = (col: string) => {
  const kept = `regexp_replace(${col}, '[^0-9.,]', '', 'g')`
  return `(CASE WHEN ${kept} LIKE '%,%' THEN replace(replace(${kept}, '.', ''), ',', '.') ELSE ${kept} END)::numeric`
}

/** 'Soja em grão', ' soja', 'MILHO GRÃO' → SOJA, MILHO, TRIGO. */
export const commodity = (col: string) =>
  `CASE WHEN UPPER(${col}) LIKE '%SOJA%' THEN 'SOJA' WHEN UPPER(${col}) LIKE '%MILHO%' THEN 'MILHO' WHEN UPPER(${col}) LIKE '%TRIGO%' THEN 'TRIGO' END`

/** Weights typed as 45230, 45.230 or 45230 kg. */
export const parseKg = (col: string) => `regexp_replace(${col}, '\\D', '', 'g')::integer`

/** Scale timestamps written as 2025-10-02 14:20:00, 02/10/2025 14:20 or 02/10/2025 14h20. */
export const parseTimestamp = (col: string) =>
  `CASE WHEN ${col} ~ '^\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}$' THEN ${col}::timestamp WHEN ${col} ~ '^\\d{2}/\\d{2}/\\d{4} \\d{2}:\\d{2}$' THEN to_timestamp(${col}, 'DD/MM/YYYY HH24:MI')::timestamp WHEN ${col} ~ '^\\d{2}/\\d{2}/\\d{4} \\d{2}h\\d{2}$' THEN to_timestamp(${col}, 'DD/MM/YYYY HH24"h"MI')::timestamp END`

/** Full state names → UF; two-letter codes are trimmed and upper-cased. */
export const stateCode = (col: string) =>
  `CASE TRIM(${col}) WHEN 'Mato Grosso' THEN 'MT' WHEN 'Mato Grosso do Sul' THEN 'MS' WHEN 'Goiás' THEN 'GO' WHEN 'Paraná' THEN 'PR' WHEN 'Minas Gerais' THEN 'MG' WHEN 'São Paulo' THEN 'SP' ELSE UPPER(TRIM(${col})) END`

export const STG_CONTRACTS = `CREATE TABLE stg_contracts AS
SELECT
  contract_number,
  producer_code,
  ${commodity('commodity')} AS commodity,
  ${parseBrNumber('volume_tons')} AS volume_tons,
  ${parseBrNumber('price_per_bag')} AS price_per_bag,
  ${parseDate('signed_at')} AS signed_at,
  LOWER(TRIM(status)) AS status
FROM raw_contracts;`

export const STG_PRODUCERS = `CREATE TABLE stg_producers AS
SELECT
  producer_code,
  INITCAP(regexp_replace(TRIM(name), '\\s+', ' ', 'g')) AS name,
  regexp_replace(document, '\\D', '', 'g') AS document,
  CASE LENGTH(regexp_replace(document, '\\D', '', 'g')) WHEN 11 THEN 'CPF' WHEN 14 THEN 'CNPJ' END AS document_type,
  city,
  ${stateCode('state')} AS state,
  registered_at::date AS registered_at
FROM raw_producers;`

export const STG_SCALE_TICKETS = `CREATE TABLE stg_scale_tickets AS
SELECT
  ticket_id,
  ${contractKey('contract_number')} AS contract_number,
  plate,
  ${commodity('commodity')} AS commodity,
  ${parseKg('gross_kg')} - ${parseKg('tare_kg')} AS net_kg,
  replace(moisture_pct, ',', '.')::numeric AS moisture_pct,
  ${parseTimestamp('weighed_at')} AS weighed_at,
  loaded_at::timestamp AS loaded_at
FROM raw_scale_tickets;`

export const STG_PAYMENTS = `CREATE TABLE stg_payments AS
SELECT
  payment_id,
  ${contractKey('contract_number')} AS contract_number,
  ${parseBrNumber('amount')} AS amount,
  ${parseDate('paid_at')} AS paid_at,
  method
FROM raw_payments;`

/** Everything chapter 2 builds, used as the starting point of later chapters. */
export const STAGING_SQL = [STG_CONTRACTS, STG_PRODUCERS, STG_SCALE_TICKETS, STG_PAYMENTS].join('\n\n')

/** One row describing a staging table: its columns and a few aggregates, for grading. */
export const describeTable = (table: string, aggregates: string) =>
  `SELECT (SELECT string_agg(column_name || ' ' || data_type, ', ' ORDER BY ordinal_position) FROM information_schema.columns WHERE table_name = '${table}') AS colunas, ${aggregates} FROM ${table}`
