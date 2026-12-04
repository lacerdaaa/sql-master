import type { TableDoc } from '../../engine/types'
import { AFTER_JULY_BATCH, INCREMENTAL_STEPS } from './incremental'

/** The warehouse after the July incremental load, with producer changes waiting in raw. */
export const AFTER_INCREMENT = `${AFTER_JULY_BATCH}\n\n${INCREMENTAL_STEPS}`

export const CHANGES_DOCS: TableDoc = {
  name: 'raw_producer_changes',
  description: 'Alterações de cadastro vindas do novo portal do produtor (já limpas).',
  columns: [
    { name: 'document', type: 'text', description: 'CPF ou CNPJ, só dígitos' },
    { name: 'name', type: 'text', description: 'Nome informado' },
    { name: 'city', type: 'text', description: 'Cidade informada' },
    { name: 'state', type: 'text', description: 'Sigla do estado' },
    { name: 'changed_at', type: 'text', description: 'Data da alteração (AAAA-MM-DD)' },
  ],
}

export const HISTORY_TABLE = `CREATE TABLE dim_producer_history (
  history_sk serial PRIMARY KEY,
  producer_sk integer NOT NULL REFERENCES dim_producer (producer_sk),
  name text NOT NULL,
  city text,
  state text NOT NULL,
  valid_from date NOT NULL,
  valid_to date NOT NULL,
  is_current boolean NOT NULL
);

CREATE UNIQUE INDEX one_current_version ON dim_producer_history (producer_sk) WHERE is_current;

INSERT INTO dim_producer_history (producer_sk, name, city, state, valid_from, valid_to, is_current)
SELECT producer_sk, name, city, state, DATE '2000-01-01', DATE '9999-12-31', true
FROM dim_producer;`

export const HISTORY_DOCS: TableDoc = {
  name: 'dim_producer_history',
  description: 'Versões de cada produtor ao longo do tempo (SCD tipo 2).',
  columns: [
    { name: 'history_sk', type: 'serial', description: 'Chave de cada versão', primaryKey: true },
    { name: 'producer_sk', type: 'integer', description: 'Produtor', references: 'dim_producer.producer_sk' },
    { name: 'name', type: 'text', description: 'Nome nessa versão' },
    { name: 'city', type: 'text', description: 'Cidade nessa versão' },
    { name: 'state', type: 'text', description: 'Estado nessa versão' },
    { name: 'valid_from', type: 'date', description: 'Primeiro dia em que a versão vale' },
    { name: 'valid_to', type: 'date', description: 'Dia em que a versão deixou de valer (9999-12-31 se vale até hoje)' },
    { name: 'is_current', type: 'boolean', description: 'É a versão atual?' },
  ],
}

const DIFFERS = '(h.name, h.city, h.state) IS DISTINCT FROM (c.name, c.city, c.state)'

export const CLOSE_VERSIONS = `UPDATE dim_producer_history h
SET valid_to = c.changed_at::date, is_current = false
FROM raw_producer_changes c
JOIN dim_producer p ON p.document = c.document
WHERE h.producer_sk = p.producer_sk
  AND h.is_current
  AND ${DIFFERS};`

export const OPEN_VERSIONS = `INSERT INTO dim_producer_history (producer_sk, name, city, state, valid_from, valid_to, is_current)
SELECT p.producer_sk, c.name, c.city, c.state, c.changed_at::date, DATE '9999-12-31', true
FROM raw_producer_changes c
JOIN dim_producer p ON p.document = c.document
WHERE NOT EXISTS (
  SELECT 1 FROM dim_producer_history h WHERE h.producer_sk = p.producer_sk AND h.is_current
);`

export const SCD_RUN = `BEGIN;\n${CLOSE_VERSIONS}\n${OPEN_VERSIONS}\nCOMMIT;`

export const HISTORY_BY_KEY =
  'SELECT p.document, h.name, h.city, h.state, h.valid_from, h.valid_to, h.is_current FROM dim_producer_history h JOIN dim_producer p ON p.producer_sk = h.producer_sk'

export { DIFFERS }
