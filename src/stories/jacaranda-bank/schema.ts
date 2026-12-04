import type { TableDoc } from '../../engine/types'

export const SCHEMA_SQL = `
CREATE TABLE employees (
  id          integer PRIMARY KEY,
  full_name   text NOT NULL,
  role        text NOT NULL,
  team        text NOT NULL,
  email       text NOT NULL UNIQUE,
  hired_at    date NOT NULL
);

CREATE TABLE customers (
  id          integer PRIMARY KEY,
  full_name   text NOT NULL,
  email       text NOT NULL,
  city        text NOT NULL,
  state       char(2) NOT NULL,
  birth_date  date NOT NULL,
  created_at  timestamp NOT NULL
);

CREATE TABLE accounts (
  id           integer PRIMARY KEY,
  customer_id  integer NOT NULL REFERENCES customers(id),
  number       text NOT NULL UNIQUE,
  type         text NOT NULL CHECK (type IN ('checking', 'savings')),
  status       text NOT NULL CHECK (status IN ('active', 'blocked', 'closed')),
  balance      numeric(12,2) NOT NULL,
  opened_at    timestamp NOT NULL
);

CREATE TABLE merchants (
  id        integer PRIMARY KEY,
  name      text NOT NULL,
  category  text NOT NULL,
  city      text NOT NULL
);

CREATE TABLE devices (
  id             integer PRIMARY KEY,
  customer_id    integer NOT NULL REFERENCES customers(id),
  fingerprint    text NOT NULL,
  platform       text NOT NULL CHECK (platform IN ('ios', 'android', 'web')),
  first_seen_at  timestamp NOT NULL
);

CREATE TABLE transactions (
  id                       integer PRIMARY KEY,
  account_id               integer NOT NULL REFERENCES accounts(id),
  kind                     text NOT NULL CHECK (kind IN ('pix_out', 'card', 'boleto', 'withdrawal')),
  amount                   numeric(12,2) NOT NULL CHECK (amount > 0),
  counterparty_account_id  integer REFERENCES accounts(id),
  merchant_id              integer REFERENCES merchants(id),
  device_id                integer REFERENCES devices(id),
  description              text,
  status                   text NOT NULL CHECK (status IN ('completed', 'pending', 'reversed')),
  created_at               timestamp NOT NULL
);

CREATE TABLE access_logs (
  id           integer PRIMARY KEY,
  employee_id  integer NOT NULL REFERENCES employees(id),
  account_id   integer NOT NULL REFERENCES accounts(id),
  action       text NOT NULL CHECK (action IN ('view_account', 'view_statement', 'update_limit')),
  accessed_at  timestamp NOT NULL
);
`

export const SCHEMA_DOCS: TableDoc[] = [
  {
    name: 'employees',
    description: 'Funcionários do Banco Jacarandá.',
    columns: [
      { name: 'id', type: 'integer', primaryKey: true, description: 'Identificador do funcionário' },
      { name: 'full_name', type: 'text', description: 'Nome completo' },
      { name: 'role', type: 'text', description: 'Cargo' },
      { name: 'team', type: 'text', description: 'Time (Risco, Dados, Suporte...)' },
      { name: 'email', type: 'text', description: 'E-mail corporativo' },
      { name: 'hired_at', type: 'date', description: 'Data de contratação' },
    ],
  },
  {
    name: 'customers',
    description: 'Clientes do banco.',
    columns: [
      { name: 'id', type: 'integer', primaryKey: true, description: 'Identificador do cliente' },
      { name: 'full_name', type: 'text', description: 'Nome completo' },
      { name: 'email', type: 'text', description: 'E-mail de cadastro' },
      { name: 'city', type: 'text', description: 'Cidade' },
      { name: 'state', type: 'char(2)', description: 'UF' },
      { name: 'birth_date', type: 'date', description: 'Data de nascimento' },
      { name: 'created_at', type: 'timestamp', description: 'Quando virou cliente' },
    ],
  },
  {
    name: 'accounts',
    description: 'Contas. Um cliente pode ter mais de uma.',
    columns: [
      { name: 'id', type: 'integer', primaryKey: true, description: 'Identificador da conta' },
      { name: 'customer_id', type: 'integer', description: 'Dono da conta → customers.id', references: 'customers.id' },
      { name: 'number', type: 'text', description: 'Número da conta' },
      { name: 'type', type: 'text', description: "'checking' (corrente) ou 'savings' (poupança)" },
      { name: 'status', type: 'text', description: "'active', 'blocked' ou 'closed'" },
      { name: 'balance', type: 'numeric', description: 'Saldo atual em R$' },
      { name: 'opened_at', type: 'timestamp', description: 'Abertura da conta' },
    ],
  },
  {
    name: 'merchants',
    description: 'Estabelecimentos onde clientes usam o cartão.',
    columns: [
      { name: 'id', type: 'integer', primaryKey: true, description: 'Identificador do estabelecimento' },
      { name: 'name', type: 'text', description: 'Nome fantasia' },
      { name: 'category', type: 'text', description: 'Categoria' },
      { name: 'city', type: 'text', description: 'Cidade' },
    ],
  },
  {
    name: 'devices',
    description: 'Aparelhos usados para acessar o app.',
    columns: [
      { name: 'id', type: 'integer', primaryKey: true, description: 'Identificador do dispositivo' },
      { name: 'customer_id', type: 'integer', description: 'Cliente → customers.id', references: 'customers.id' },
      { name: 'fingerprint', type: 'text', description: 'Impressão digital do aparelho' },
      { name: 'platform', type: 'text', description: "'ios', 'android' ou 'web'" },
      { name: 'first_seen_at', type: 'timestamp', description: 'Primeiro acesso por esse aparelho' },
    ],
  },
  {
    name: 'transactions',
    description: 'Saídas de dinheiro das contas: PIX, cartão, boleto e saque.',
    columns: [
      { name: 'id', type: 'integer', primaryKey: true, description: 'Identificador da transação' },
      { name: 'account_id', type: 'integer', description: 'Conta de origem → accounts.id', references: 'accounts.id' },
      { name: 'kind', type: 'text', description: "'pix_out', 'card', 'boleto' ou 'withdrawal'" },
      { name: 'amount', type: 'numeric', description: 'Valor em R$' },
      { name: 'counterparty_account_id', type: 'integer', description: 'Conta de destino de um PIX → accounts.id', references: 'accounts.id' },
      { name: 'merchant_id', type: 'integer', description: 'Estabelecimento, em compras com cartão → merchants.id', references: 'merchants.id' },
      { name: 'device_id', type: 'integer', description: 'Aparelho que fez a transação → devices.id', references: 'devices.id' },
      { name: 'description', type: 'text', description: 'Descrição digitada ou gerada' },
      { name: 'status', type: 'text', description: "'completed', 'pending' ou 'reversed'" },
      { name: 'created_at', type: 'timestamp', description: 'Data e hora da transação' },
    ],
  },
  {
    name: 'access_logs',
    description: 'Registro de funcionários consultando contas de clientes.',
    columns: [
      { name: 'id', type: 'integer', primaryKey: true, description: 'Identificador do registro' },
      { name: 'employee_id', type: 'integer', description: 'Funcionário → employees.id', references: 'employees.id' },
      { name: 'account_id', type: 'integer', description: 'Conta consultada → accounts.id', references: 'accounts.id' },
      { name: 'action', type: 'text', description: "'view_account', 'view_statement' ou 'update_limit'" },
      { name: 'accessed_at', type: 'timestamp', description: 'Data e hora do acesso' },
    ],
  },
]
