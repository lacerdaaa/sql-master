import type { TableDoc } from '../../engine/types'

/**
 * Raw tables as they arrive from the source systems: everything is text,
 * nothing is validated, and each system has its own habits.
 */
export const SCHEMA_SQL = `
CREATE TABLE raw_producers (
  producer_code  text,
  name           text,
  document       text,
  city           text,
  state          text,
  registered_at  text
);

CREATE TABLE raw_contracts (
  contract_number  text,
  producer_code    text,
  commodity        text,
  volume_tons      text,
  price_per_bag    text,
  signed_at        text,
  status           text
);

CREATE TABLE raw_scale_tickets (
  ticket_id        text,
  contract_number  text,
  plate            text,
  commodity        text,
  gross_kg         text,
  tare_kg          text,
  moisture_pct     text,
  weighed_at       text,
  loaded_at        text
);

CREATE TABLE raw_payments (
  payment_id       text,
  contract_number  text,
  amount           text,
  paid_at          text,
  method           text
);
`

export const SCHEMA_DOCS: TableDoc[] = [
  {
    name: 'raw_producers',
    description: 'Cadastro de produtores, exportado do sistema de contratos.',
    columns: [
      { name: 'producer_code', type: 'text', description: 'Código do produtor no sistema de contratos' },
      { name: 'name', type: 'text', description: 'Nome ou razão social' },
      { name: 'document', type: 'text', description: 'CPF ou CNPJ, do jeito que foi digitado' },
      { name: 'city', type: 'text', description: 'Cidade' },
      { name: 'state', type: 'text', description: 'Estado' },
      { name: 'registered_at', type: 'text', description: 'Data de cadastro' },
    ],
  },
  {
    name: 'raw_contracts',
    description: 'Contratos de compra de grãos, exportados do sistema de contratos.',
    columns: [
      { name: 'contract_number', type: 'text', description: 'Número do contrato' },
      { name: 'producer_code', type: 'text', description: 'Produtor → raw_producers.producer_code' },
      { name: 'commodity', type: 'text', description: 'Grão contratado' },
      { name: 'volume_tons', type: 'text', description: 'Volume contratado, em toneladas' },
      { name: 'price_per_bag', type: 'text', description: 'Preço por saca de 60 kg, em R$' },
      { name: 'signed_at', type: 'text', description: 'Data da assinatura' },
      { name: 'status', type: 'text', description: 'Situação do contrato' },
    ],
  },
  {
    name: 'raw_scale_tickets',
    description: 'Pesagens de caminhões, exportadas do sistema da balança.',
    columns: [
      { name: 'ticket_id', type: 'text', description: 'Número do ticket de pesagem' },
      { name: 'contract_number', type: 'text', description: 'Contrato informado pelo motorista' },
      { name: 'plate', type: 'text', description: 'Placa do caminhão' },
      { name: 'commodity', type: 'text', description: 'Grão descarregado' },
      { name: 'gross_kg', type: 'text', description: 'Peso bruto (caminhão cheio), em kg' },
      { name: 'tare_kg', type: 'text', description: 'Tara (caminhão vazio), em kg' },
      { name: 'moisture_pct', type: 'text', description: 'Umidade do grão, em %' },
      { name: 'weighed_at', type: 'text', description: 'Data e hora da pesagem' },
      { name: 'loaded_at', type: 'text', description: 'Quando a linha chegou ao data lake' },
    ],
  },
  {
    name: 'raw_payments',
    description: 'Pagamentos a produtores, exportados do sistema financeiro.',
    columns: [
      { name: 'payment_id', type: 'text', description: 'Identificador do pagamento' },
      { name: 'contract_number', type: 'text', description: 'Contrato pago' },
      { name: 'amount', type: 'text', description: 'Valor pago, em R$' },
      { name: 'paid_at', type: 'text', description: 'Data do pagamento' },
      { name: 'method', type: 'text', description: 'Forma de pagamento' },
    ],
  },
]
