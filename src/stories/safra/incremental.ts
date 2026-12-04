import { generateSafra } from './seed'
import { STAGING_SQL } from './cleaning'
import { IDEMPOTENT_LOAD_SQL, LOAD_FACT_PAYMENT, MODEL_SQL } from './warehouse'
import type { TableDoc } from '../../engine/types'

const world = generateSafra()

export const WATERMARK_TABLE = `CREATE TABLE etl_watermark (
  table_name text PRIMARY KEY,
  last_loaded_at timestamp NOT NULL
);
INSERT INTO etl_watermark (table_name, last_loaded_at)
SELECT 'fact_delivery', MAX(loaded_at) FROM stg_scale_tickets;`

export const WATERMARK_DOCS: TableDoc = {
  name: 'etl_watermark',
  description: 'Até onde cada tabela do data warehouse já foi carregada.',
  columns: [
    { name: 'table_name', type: 'text', description: 'Tabela carregada', primaryKey: true },
    { name: 'last_loaded_at', type: 'timestamp', description: 'Maior loaded_at já carregado' },
  ],
}

const REFRESH_STAGING = `DROP TABLE stg_producers, stg_contracts, stg_scale_tickets, stg_payments;\n${STAGING_SQL}`

/**
 * The warehouse after its first load, with a watermark, and then the July batch
 * arriving in the raw tables and flowing into a rebuilt staging.
 */
export const AFTER_JULY_BATCH = [STAGING_SQL, MODEL_SQL, IDEMPOTENT_LOAD_SQL, WATERMARK_TABLE, world.updatesSql, REFRESH_STAGING].join('\n\n')

const NEW_SINCE_WATERMARK = "t.loaded_at > (SELECT last_loaded_at FROM etl_watermark WHERE table_name = 'fact_delivery')"

export const MERGE_DELIVERIES = `MERGE INTO fact_delivery f
USING (
  SELECT DISTINCT ON (t.ticket_id) t.ticket_id, c.contract_sk, to_char(t.weighed_at, 'YYYYMMDD')::integer AS date_sk, t.net_kg, t.moisture_pct, t.weighed_at
  FROM stg_scale_tickets t
  JOIN dim_contract c ON c.contract_number = t.contract_number
  WHERE ${NEW_SINCE_WATERMARK}
  ORDER BY t.ticket_id, t.loaded_at DESC
) s
ON f.ticket_id = s.ticket_id
WHEN MATCHED THEN
  UPDATE SET contract_sk = s.contract_sk, date_sk = s.date_sk, net_kg = s.net_kg, moisture_pct = s.moisture_pct, weighed_at = s.weighed_at
WHEN NOT MATCHED THEN
  INSERT (ticket_id, contract_sk, date_sk, net_kg, moisture_pct, weighed_at)
  VALUES (s.ticket_id, s.contract_sk, s.date_sk, s.net_kg, s.moisture_pct, s.weighed_at);`

export const ADVANCE_WATERMARK = `UPDATE etl_watermark
SET last_loaded_at = (SELECT MAX(loaded_at) FROM stg_scale_tickets)
WHERE table_name = 'fact_delivery';`

export const LOAD_NEW_PAYMENTS = LOAD_FACT_PAYMENT.replace(/;$/, '\nON CONFLICT (payment_id) DO NOTHING;')

/** The incremental steps, without transaction control (usable inside a mission setup). */
export const INCREMENTAL_STEPS = `${MERGE_DELIVERIES}\n${ADVANCE_WATERMARK}\n${LOAD_NEW_PAYMENTS}`

export const INCREMENTAL_SQL = `BEGIN;\n${INCREMENTAL_STEPS}\nCOMMIT;`

export { NEW_SINCE_WATERMARK }
