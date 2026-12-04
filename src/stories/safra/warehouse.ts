import type { TableDoc } from '../../engine/types'

/**
 * The Grão Alto data warehouse: a star schema with deliveries and payments as
 * facts, and producers, contracts and calendar days as dimensions.
 */

export const DIM_PRODUCER = `CREATE TABLE dim_producer (
  producer_sk serial PRIMARY KEY,
  document text NOT NULL UNIQUE,
  document_type text NOT NULL,
  name text NOT NULL,
  city text,
  state text NOT NULL
);`

export const DIM_CONTRACT = `CREATE TABLE dim_contract (
  contract_sk serial PRIMARY KEY,
  contract_number text NOT NULL UNIQUE,
  producer_sk integer NOT NULL REFERENCES dim_producer (producer_sk),
  commodity text NOT NULL,
  volume_tons numeric(12,2) NOT NULL,
  price_per_bag numeric(10,2) NOT NULL,
  signed_at date NOT NULL,
  status text NOT NULL
);`

export const DIM_DATE = `CREATE TABLE dim_date (
  date_sk integer PRIMARY KEY,
  full_date date NOT NULL UNIQUE,
  year integer NOT NULL,
  month integer NOT NULL,
  day integer NOT NULL,
  weekday integer NOT NULL
);`

export const FILL_DIM_DATE = `INSERT INTO dim_date (date_sk, full_date, year, month, day, weekday)
SELECT
  to_char(d, 'YYYYMMDD')::integer,
  d::date,
  EXTRACT(YEAR FROM d),
  EXTRACT(MONTH FROM d),
  EXTRACT(DAY FROM d),
  EXTRACT(ISODOW FROM d)
FROM generate_series(DATE '2025-09-01', DATE '2026-07-31', INTERVAL '1 day') AS d;`

export const FACT_DELIVERY = `CREATE TABLE fact_delivery (
  ticket_id text PRIMARY KEY,
  contract_sk integer NOT NULL REFERENCES dim_contract (contract_sk),
  date_sk integer NOT NULL REFERENCES dim_date (date_sk),
  net_kg integer NOT NULL CHECK (net_kg > 0),
  moisture_pct numeric(4,1) NOT NULL,
  weighed_at timestamp NOT NULL
);`

export const FACT_PAYMENT = `CREATE TABLE fact_payment (
  payment_id text PRIMARY KEY,
  contract_sk integer NOT NULL REFERENCES dim_contract (contract_sk),
  date_sk integer NOT NULL REFERENCES dim_date (date_sk),
  amount numeric(14,2) NOT NULL CHECK (amount > 0)
);`

export const MODEL_SQL = [DIM_PRODUCER, DIM_CONTRACT, DIM_DATE, FACT_DELIVERY, FACT_PAYMENT].join('\n\n')

export const LOAD_DIM_PRODUCER = `INSERT INTO dim_producer (document, document_type, name, city, state)
SELECT DISTINCT ON (document) document, document_type, name, city, state
FROM stg_producers
ORDER BY document, registered_at;`

export const LOAD_DIM_CONTRACT = `INSERT INTO dim_contract (contract_number, producer_sk, commodity, volume_tons, price_per_bag, signed_at, status)
SELECT c.contract_number, p.producer_sk, c.commodity, c.volume_tons, c.price_per_bag, c.signed_at, c.status
FROM stg_contracts c
JOIN stg_producers sp ON sp.producer_code = c.producer_code
JOIN dim_producer p ON p.document = sp.document;`

export const LOAD_FACT_DELIVERY = `INSERT INTO fact_delivery (ticket_id, contract_sk, date_sk, net_kg, moisture_pct, weighed_at)
SELECT DISTINCT ON (t.ticket_id) t.ticket_id, c.contract_sk, to_char(t.weighed_at, 'YYYYMMDD')::integer, t.net_kg, t.moisture_pct, t.weighed_at
FROM stg_scale_tickets t
JOIN dim_contract c ON c.contract_number = t.contract_number
ORDER BY t.ticket_id, t.loaded_at DESC;`

export const LOAD_FACT_PAYMENT = `INSERT INTO fact_payment (payment_id, contract_sk, date_sk, amount)
SELECT p.payment_id, c.contract_sk, to_char(p.paid_at, 'YYYYMMDD')::integer, p.amount
FROM stg_payments p
JOIN dim_contract c ON c.contract_number = p.contract_number;`

/** First load of the model from staging; chapter 4 teaches each step. */
export const LOAD_SQL = [FILL_DIM_DATE, LOAD_DIM_PRODUCER, LOAD_DIM_CONTRACT, LOAD_FACT_DELIVERY, LOAD_FACT_PAYMENT].join('\n\n')

/** The same load, safe to run again: rows already loaded are skipped. */
export const IDEMPOTENT_LOAD_SQL = [
  FILL_DIM_DATE.replace(/;$/, '\nON CONFLICT (date_sk) DO NOTHING;'),
  LOAD_DIM_PRODUCER.replace(/;$/, '\nON CONFLICT (document) DO NOTHING;'),
  LOAD_DIM_CONTRACT.replace(/;$/, '\nON CONFLICT (contract_number) DO NOTHING;'),
  LOAD_FACT_DELIVERY.replace(/;$/, '\nON CONFLICT (ticket_id) DO NOTHING;'),
  LOAD_FACT_PAYMENT.replace(/;$/, '\nON CONFLICT (payment_id) DO NOTHING;'),
].join('\n\n')

export const STAGING_DOCS: TableDoc[] = [
  {
    name: 'stg_producers',
    description: 'Produtores limpos (ainda com os cadastros duplicados).',
    columns: [
      { name: 'producer_code', type: 'text', description: 'Código no sistema de contratos' },
      { name: 'name', type: 'text', description: 'Nome em formato título' },
      { name: 'document', type: 'text', description: 'CPF ou CNPJ, só dígitos' },
      { name: 'document_type', type: 'text', description: "'CPF' ou 'CNPJ'" },
      { name: 'city', type: 'text', description: 'Cidade' },
      { name: 'state', type: 'text', description: 'Sigla do estado' },
      { name: 'registered_at', type: 'date', description: 'Data de cadastro' },
    ],
  },
  {
    name: 'stg_contracts',
    description: 'Contratos limpos e tipados.',
    columns: [
      { name: 'contract_number', type: 'text', description: 'Número do contrato' },
      { name: 'producer_code', type: 'text', description: 'Produtor → stg_producers.producer_code' },
      { name: 'commodity', type: 'text', description: "'SOJA', 'MILHO' ou 'TRIGO'" },
      { name: 'volume_tons', type: 'numeric', description: 'Volume contratado, em toneladas' },
      { name: 'price_per_bag', type: 'numeric', description: 'Preço por saca de 60 kg' },
      { name: 'signed_at', type: 'date', description: 'Assinatura' },
      { name: 'status', type: 'text', description: "'ativo', 'encerrado' ou 'cancelado'" },
    ],
  },
  {
    name: 'stg_scale_tickets',
    description: 'Pesagens limpas (ainda com os tickets reenviados).',
    columns: [
      { name: 'ticket_id', type: 'text', description: 'Número do ticket' },
      { name: 'contract_number', type: 'text', description: 'Contrato na forma canônica, ou NULL' },
      { name: 'plate', type: 'text', description: 'Placa' },
      { name: 'commodity', type: 'text', description: 'Grão descarregado' },
      { name: 'net_kg', type: 'integer', description: 'Peso líquido em kg' },
      { name: 'moisture_pct', type: 'numeric', description: 'Umidade em %' },
      { name: 'weighed_at', type: 'timestamp', description: 'Data e hora da pesagem' },
      { name: 'loaded_at', type: 'timestamp', description: 'Chegada ao data lake' },
    ],
  },
  {
    name: 'stg_payments',
    description: 'Pagamentos limpos e tipados.',
    columns: [
      { name: 'payment_id', type: 'text', description: 'Identificador do pagamento' },
      { name: 'contract_number', type: 'text', description: 'Contrato na forma canônica' },
      { name: 'amount', type: 'numeric', description: 'Valor pago, em R$' },
      { name: 'paid_at', type: 'date', description: 'Data do pagamento' },
      { name: 'method', type: 'text', description: 'Forma de pagamento' },
    ],
  },
]

const dimProducer: TableDoc = {
  name: 'dim_producer',
  description: 'Dimensão de produtores: uma linha por pessoa ou empresa (documento).',
  columns: [
    { name: 'producer_sk', type: 'serial', description: 'Chave substituta', primaryKey: true },
    { name: 'document', type: 'text', description: 'CPF ou CNPJ, só dígitos. Único.' },
    { name: 'document_type', type: 'text', description: "'CPF' ou 'CNPJ'" },
    { name: 'name', type: 'text', description: 'Nome' },
    { name: 'city', type: 'text', description: 'Cidade (pode faltar)' },
    { name: 'state', type: 'text', description: 'Sigla do estado' },
  ],
}

const dimContract: TableDoc = {
  name: 'dim_contract',
  description: 'Dimensão de contratos.',
  columns: [
    { name: 'contract_sk', type: 'serial', description: 'Chave substituta', primaryKey: true },
    { name: 'contract_number', type: 'text', description: 'Número do contrato. Único.' },
    { name: 'producer_sk', type: 'integer', description: 'Produtor', references: 'dim_producer.producer_sk' },
    { name: 'commodity', type: 'text', description: 'Grão' },
    { name: 'volume_tons', type: 'numeric(12,2)', description: 'Volume contratado' },
    { name: 'price_per_bag', type: 'numeric(10,2)', description: 'Preço por saca' },
    { name: 'signed_at', type: 'date', description: 'Assinatura' },
    { name: 'status', type: 'text', description: 'Situação' },
  ],
}

const dimDate: TableDoc = {
  name: 'dim_date',
  description: 'Dimensão de calendário: um dia por linha.',
  columns: [
    { name: 'date_sk', type: 'integer', description: 'AAAAMMDD, como 20260706', primaryKey: true },
    { name: 'full_date', type: 'date', description: 'A data. Única.' },
    { name: 'year', type: 'integer', description: 'Ano' },
    { name: 'month', type: 'integer', description: 'Mês (1 a 12)' },
    { name: 'day', type: 'integer', description: 'Dia do mês' },
    { name: 'weekday', type: 'integer', description: 'Dia da semana ISO (1 = segunda, 7 = domingo)' },
  ],
}

const factDelivery: TableDoc = {
  name: 'fact_delivery',
  description: 'Fato de entregas: uma linha por pesagem.',
  columns: [
    { name: 'ticket_id', type: 'text', description: 'Ticket da balança', primaryKey: true },
    { name: 'contract_sk', type: 'integer', description: 'Contrato', references: 'dim_contract.contract_sk' },
    { name: 'date_sk', type: 'integer', description: 'Dia da pesagem', references: 'dim_date.date_sk' },
    { name: 'net_kg', type: 'integer', description: 'Peso líquido. Sempre maior que zero.' },
    { name: 'moisture_pct', type: 'numeric(4,1)', description: 'Umidade' },
    { name: 'weighed_at', type: 'timestamp', description: 'Data e hora da pesagem' },
  ],
}

const factPayment: TableDoc = {
  name: 'fact_payment',
  description: 'Fato de pagamentos: uma linha por pagamento.',
  columns: [
    { name: 'payment_id', type: 'text', description: 'Pagamento', primaryKey: true },
    { name: 'contract_sk', type: 'integer', description: 'Contrato pago', references: 'dim_contract.contract_sk' },
    { name: 'date_sk', type: 'integer', description: 'Dia do pagamento', references: 'dim_date.date_sk' },
    { name: 'amount', type: 'numeric(14,2)', description: 'Valor. Sempre maior que zero.' },
  ],
}

export const MODEL_DOCS = { dimProducer, dimContract, dimDate, factDelivery, factPayment }
export const ALL_MODEL_DOCS: TableDoc[] = [dimProducer, dimContract, dimDate, factDelivery, factPayment]

/**
 * Describes the structure of the given tables as rows of (table, kind, name, detail):
 * columns with base type and nullability, and constraints with their columns and
 * referenced table. Used to grade DDL missions without caring about column order
 * or constraint names.
 */
export const describeStructure = (tables: string[]) => {
  const list = tables.map((t) => `'${t}'`).join(', ')
  return `SELECT c.relname::text AS tabela, 'coluna' AS tipo, a.attname::text AS nome, a.atttypid::regtype::text || CASE WHEN a.attnotnull THEN ' not null' ELSE '' END AS detalhe
FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
WHERE c.relname IN (${list}) AND c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped
UNION ALL
SELECT k.conrelid::regclass::text, CASE k.contype WHEN 'p' THEN 'primary key' WHEN 'u' THEN 'unique' WHEN 'f' THEN 'foreign key' ELSE 'check' END,
  (SELECT string_agg(attname, ',' ORDER BY attname) FROM pg_attribute WHERE attrelid = k.conrelid AND attnum = ANY (k.conkey)),
  COALESCE(k.confrelid::regclass::text, '')
FROM pg_constraint k
WHERE k.conrelid::regclass::text IN (${list}) AND k.contype IN ('p', 'u', 'f', 'c')`
}
