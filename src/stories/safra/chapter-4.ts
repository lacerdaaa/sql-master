import type { Chapter, TableDoc } from '../../engine/types'
import { STAGING_SQL } from './cleaning'
import {
  ALL_MODEL_DOCS,
  FILL_DIM_DATE,
  IDEMPOTENT_LOAD_SQL,
  LOAD_DIM_CONTRACT,
  LOAD_DIM_PRODUCER,
  LOAD_FACT_DELIVERY,
  LOAD_FACT_PAYMENT,
  MODEL_SQL,
  STAGING_DOCS,
} from './warehouse'

const EMPTY_MODEL = `${STAGING_SQL}\n${MODEL_SQL}`
const TABLES = [...STAGING_DOCS, ...ALL_MODEL_DOCS]

export const QUARANTINE_TICKETS = `CREATE TABLE quarantine_tickets AS
SELECT DISTINCT ON (t.ticket_id)
  t.ticket_id,
  t.contract_number,
  t.net_kg,
  t.weighed_at,
  CASE WHEN t.contract_number IS NULL THEN 'sem contrato' ELSE 'contrato inexistente' END AS reason
FROM stg_scale_tickets t
WHERE t.contract_number IS NULL
   OR NOT EXISTS (SELECT 1 FROM dim_contract c WHERE c.contract_number = t.contract_number)
ORDER BY t.ticket_id, t.loaded_at DESC;`

export const QUARANTINE_DOCS: TableDoc = {
  name: 'quarantine_tickets',
  description: 'Pesagens que não puderam entrar no data warehouse, com o motivo.',
  columns: [
    { name: 'ticket_id', type: 'text', description: 'Ticket da balança' },
    { name: 'contract_number', type: 'text', description: 'Contrato informado (canônico ou NULL)' },
    { name: 'net_kg', type: 'integer', description: 'Peso líquido' },
    { name: 'weighed_at', type: 'timestamp', description: 'Data e hora da pesagem' },
    { name: 'reason', type: 'text', description: "'sem contrato' ou 'contrato inexistente'" },
  ],
}

const DEDUP = `SELECT COUNT(*) AS pesagens, SUM(net_kg) AS kg
FROM (
  SELECT net_kg, ROW_NUMBER() OVER (PARTITION BY ticket_id ORDER BY loaded_at DESC) AS n
  FROM stg_scale_tickets
) t
WHERE n = 1`

const PRODUCERS_BY_KEY = 'SELECT document, document_type, name, city, state FROM dim_producer'
const CONTRACTS_BY_KEY =
  'SELECT c.contract_number, p.document, c.commodity, c.volume_tons, c.price_per_bag, c.signed_at, c.status FROM dim_contract c JOIN dim_producer p ON p.producer_sk = c.producer_sk'
const DELIVERIES_BY_KEY =
  'SELECT f.ticket_id, c.contract_number, f.date_sk, f.net_kg, f.moisture_pct, f.weighed_at FROM fact_delivery f JOIN dim_contract c ON c.contract_sk = f.contract_sk'
const PAYMENTS_BY_KEY =
  'SELECT f.payment_id, c.contract_number, f.date_sk, f.amount FROM fact_payment f JOIN dim_contract c ON c.contract_sk = f.contract_sk'
const LOAD_SUMMARY = `SELECT
  (SELECT COUNT(*) FROM dim_date) AS dias,
  (SELECT COUNT(*) FROM dim_producer) AS produtores,
  (SELECT COUNT(*) FROM dim_contract) AS contratos,
  (SELECT COUNT(*) || ' / ' || SUM(net_kg) FROM fact_delivery) AS entregas,
  (SELECT COUNT(*) || ' / ' || SUM(amount) FROM fact_payment) AS pagamentos`

const IDEMPOTENT_PAYMENTS = LOAD_FACT_PAYMENT.replace(/;$/, '\nON CONFLICT (payment_id) DO NOTHING;')

export const CHAPTER_4: Chapter = {
  id: 'safra-4',
  number: 4,
  title: 'Primeira carga',
  synopsis:
    'Quinta, 9 de julho. O modelo está criado e vazio. Hoje os dados passam da staging para o data warehouse, e cada regra do modelo vai cobrar o seu preço: o que não se encaixa, não entra.',
  missions: [
    {
      id: 's4-producers',
      title: 'Um produtor, uma linha',
      concepts: ['INSERT … SELECT', 'DISTINCT ON'],
      briefing: [
        {
          from: 'bianca',
          text: 'Primeira carga: dim_producer. Se você mandar a staging inteira, os oito documentos repetidos vão bater no UNIQUE e a carga inteira falha.',
        },
        { from: 'sonia', text: 'Quando tem dois cadastros, vale o mais antigo. Foi o primeiro que o financeiro conheceu.' },
      ],
      task: 'Carregue dim_producer a partir de stg_producers, com uma linha por documento. Quando o documento tiver mais de um cadastro, use o de registered_at mais antigo. A chave substituta é gerada pelo banco.',
      lesson: {
        title: 'INSERT … SELECT e DISTINCT ON',
        body: 'INSERT INTO tabela (colunas) SELECT … insere de uma vez tudo o que a consulta devolver; colunas omitidas, como uma serial, recebem o valor padrão. DISTINCT ON (coluna) é do Postgres: mantém só a primeira linha de cada valor, e o ORDER BY decide qual é a primeira (ele precisa começar pelas mesmas colunas do DISTINCT ON).',
        example:
          'INSERT INTO dim_customer (tax_id, name)\nSELECT DISTINCT ON (tax_id) tax_id, name\nFROM stg_customers\nORDER BY tax_id, created_at;',
      },
      setup: EMPTY_MODEL,
      tables: TABLES,
      solution: LOAD_DIM_PRODUCER,
      verify: PRODUCERS_BY_KEY,
      check: {},
      hints: [
        'INSERT INTO dim_producer (document, document_type, name, city, state) SELECT … FROM stg_producers.',
        'Use SELECT DISTINCT ON (document) … ORDER BY document, registered_at.',
        LOAD_DIM_PRODUCER,
      ],
      xp: 200,
      clue: {
        title: 'Cento e vinte',
        body: 'A dimensão nasceu com 120 produtores. Os oito cadastros duplicados viraram uma linha cada, sem ninguém precisar apagar nada nas fontes.',
      },
    },
    {
      id: 's4-contracts',
      title: 'Trocando código por chave',
      concepts: ['Busca de chave substituta'],
      briefing: [
        {
          from: 'bianca',
          text: 'O contrato conhece o producer_code. O data warehouse quer o producer_sk. No meio do caminho tem o documento.',
        },
        { from: 'bianca', text: 'É assim toda carga de dimensão ou fato: chave de negócio entra, chave substituta sai.' },
      ],
      task: 'Com dim_producer já carregada, carregue dim_contract a partir de stg_contracts, trocando producer_code pelo producer_sk certo (stg_contracts → stg_producers pelo código → dim_producer pelo documento).',
      lesson: {
        title: 'Lookup de chave substituta',
        body: 'A staging fala a língua das fontes; o data warehouse, a das chaves substitutas. Na carga, um JOIN com a dimensão pela chave de negócio traduz uma na outra. Se a busca não encontra a linha, o JOIN a descarta: por isso vale contar antes e depois.',
        example:
          'INSERT INTO fact_sale (sale_id, customer_sk, amount)\nSELECT s.sale_id, c.customer_sk, s.amount\nFROM stg_sales s\nJOIN dim_customer c ON c.tax_id = s.tax_id;',
      },
      setup: `${EMPTY_MODEL}\n${LOAD_DIM_PRODUCER}`,
      tables: TABLES,
      solution: LOAD_DIM_CONTRACT,
      verify: CONTRACTS_BY_KEY,
      check: {},
      hints: [
        'FROM stg_contracts c JOIN stg_producers sp ON sp.producer_code = c.producer_code JOIN dim_producer p ON p.document = sp.document.',
        'No SELECT, use p.producer_sk no lugar do código. As outras colunas vêm de c.',
        LOAD_DIM_CONTRACT,
      ],
      xp: 200,
      clue: {
        title: 'Trezentos de trezentos',
        body: 'Todos os contratos acharam o seu produtor, inclusive os assinados com o código duplicado: os dois códigos levam ao mesmo documento.',
      },
    },
    {
      id: 's4-dedup',
      title: 'A última versão vale',
      concepts: ['ROW_NUMBER', 'Deduplicação'],
      briefing: [
        { from: 'valdir', text: 'A balança reenvia uma pesagem quando a conexão cai. Às vezes reenvia corrigida.' },
        {
          from: 'bianca',
          text: 'Então a regra é: uma linha por ticket, a que chegou por último. DISTINCT ON resolve, mas quero que você conheça o jeito que funciona em qualquer banco.',
        },
      ],
      task: 'Em stg_scale_tickets, numere as linhas de cada ticket_id da chegada mais recente (loaded_at) para a mais antiga e fique só com a primeira de cada. Mostre numa linha quantas pesagens sobraram e a soma de net_kg delas.',
      lesson: {
        title: 'Deduplicando com ROW_NUMBER',
        body: 'ROW_NUMBER() OVER (PARTITION BY chave ORDER BY critério) numera as linhas de cada chave começando em 1. Filtrar n = 1 numa consulta de fora deixa uma linha por chave, escolhida pelo critério. Funciona em Postgres, SQL Server, Oracle e no que mais tiver window functions.',
        example:
          'SELECT *\nFROM (\n  SELECT *, ROW_NUMBER() OVER (PARTITION BY email ORDER BY updated_at DESC) AS n\n  FROM stg_customers\n) t\nWHERE n = 1;',
      },
      setup: STAGING_SQL,
      tables: STAGING_DOCS,
      solution: DEDUP,
      check: {},
      hints: [
        'Na subquery: ROW_NUMBER() OVER (PARTITION BY ticket_id ORDER BY loaded_at DESC) AS n.',
        'Por fora: WHERE n = 1, com COUNT(*) e SUM(net_kg).',
        `${DEDUP};`,
      ],
      xp: 200,
      clue: {
        title: 'Grão que não existia',
        body: 'Sem as repetições, sobram 3.985 pesagens. As 45 cópias somavam mais de 1.300 toneladas de grão que nunca passaram pela balança.',
      },
    },
    {
      id: 's4-quarantine',
      title: 'Quarentena',
      concepts: ['Rejeitar com motivo'],
      briefing: [
        {
          from: 'bianca',
          text: 'Pesagem sem contrato não entra no fato: a chave estrangeira não deixa. Mas ela também não pode sumir. Vai para uma quarentena, com o motivo escrito.',
        },
        { from: 'valdir', text: 'E essa lista vem para mim. Alguém vai ter que explicar cada uma.' },
      ],
      task: "Com as dimensões carregadas, crie quarantine_tickets com uma linha por ticket (a versão mais recente) das pesagens sem contrato ou com contrato inexistente em dim_contract: ticket_id, contract_number, net_kg, weighed_at e reason ('sem contrato' quando o contrato é NULL, 'contrato inexistente' nos outros casos).",
      lesson: {
        title: 'Dado rejeitado não some',
        body: 'Uma carga confiável separa o que entrou, o que foi rejeitado e por quê. A quarentena guarda as linhas recusadas com um motivo legível, para alguém corrigir na origem. Assim, origem = carregado + quarentena, e essa conta precisa fechar sempre.',
        example:
          "CREATE TABLE rejected_sales AS\nSELECT s.*, 'cliente desconhecido' AS reason\nFROM stg_sales s\nWHERE NOT EXISTS (SELECT 1 FROM dim_customer c WHERE c.tax_id = s.tax_id);",
      },
      setup: `${EMPTY_MODEL}\n${FILL_DIM_DATE}\n${LOAD_DIM_PRODUCER}\n${LOAD_DIM_CONTRACT}`,
      tables: TABLES,
      solution: QUARANTINE_TICKETS,
      verify: 'SELECT reason, COUNT(*), SUM(net_kg) FROM quarantine_tickets GROUP BY reason',
      check: {},
      hints: [
        "No WHERE: t.contract_number IS NULL OR NOT EXISTS (SELECT 1 FROM dim_contract c WHERE c.contract_number = t.contract_number).",
        "Para uma linha por ticket: DISTINCT ON (t.ticket_id) … ORDER BY t.ticket_id, t.loaded_at DESC. O motivo é um CASE WHEN t.contract_number IS NULL THEN 'sem contrato' ELSE 'contrato inexistente' END.",
        QUARANTINE_TICKETS,
      ],
      xp: 225,
      clue: {
        title: 'Duzentas e dezessete',
        body: '124 pesagens sem contrato e 93 com contrato inexistente: 217 cargas, mais de 7 mil toneladas, esperando explicação. Agora elas têm nome, peso e data.',
      },
    },
    {
      id: 's4-facts',
      title: 'O fato de entregas, cheio',
      concepts: ['Carga de fato', 'Chaves e datas'],
      briefing: [
        { from: 'bianca', text: 'Agora o fato. Uma linha por pesagem, só a última versão, só com contrato válido, com as chaves substitutas e o dia.' },
        { from: 'bianca', text: 'A chave do dia é a data no formato AAAAMMDD. Ela tem que existir no calendário, senão a chave estrangeira recusa.' },
      ],
      task: "Com as dimensões carregadas, carregue fact_delivery a partir de stg_scale_tickets: uma linha por ticket (a de loaded_at mais recente), só com contrato existente, trocando o número do contrato por contract_sk e calculando date_sk como to_char(weighed_at, 'YYYYMMDD')::integer.",
      lesson: {
        title: 'Carregando um fato',
        body: 'A carga de um fato junta tudo: deduplicar no grão, traduzir chaves de negócio em substitutas e calcular a chave de data. O INNER JOIN com a dimensão já descarta o que não tem par, e a quarentena da missão anterior garante que esse descarte não é silencioso.',
        example:
          "INSERT INTO fact_sale (sale_id, store_sk, date_sk, amount)\nSELECT DISTINCT ON (s.sale_id) s.sale_id, st.store_sk, to_char(s.sold_at, 'YYYYMMDD')::integer, s.amount\nFROM stg_sales s\nJOIN dim_store st ON st.code = s.store_code\nORDER BY s.sale_id, s.loaded_at DESC;",
      },
      setup: `${EMPTY_MODEL}\n${FILL_DIM_DATE}\n${LOAD_DIM_PRODUCER}\n${LOAD_DIM_CONTRACT}`,
      tables: TABLES,
      solution: LOAD_FACT_DELIVERY,
      verify: DELIVERIES_BY_KEY,
      check: {},
      hints: [
        'FROM stg_scale_tickets t JOIN dim_contract c ON c.contract_number = t.contract_number.',
        "SELECT DISTINCT ON (t.ticket_id) t.ticket_id, c.contract_sk, to_char(t.weighed_at, 'YYYYMMDD')::integer, t.net_kg, t.moisture_pct, t.weighed_at … ORDER BY t.ticket_id, t.loaded_at DESC.",
        LOAD_FACT_DELIVERY,
      ],
      xp: 225,
      clue: {
        title: 'A conta fecha',
        body: '3.768 entregas no fato mais 217 na quarentena dão as 3.985 pesagens únicas. Nenhuma carga foi esquecida no caminho.',
      },
    },
    {
      id: 's4-rerun',
      title: 'Rodar de novo',
      concepts: ['ON CONFLICT', 'Idempotência'],
      briefing: [
        {
          from: 'bianca',
          text: 'Carga de verdade cai no meio. Quando cai, alguém roda de novo. Se rodar de novo duplica dados ou quebra, a carga está errada.',
        },
        { from: 'sonia', text: 'Meu pagamento não pode aparecer duas vezes porque o servidor reiniciou.' },
      ],
      task: 'Escreva a carga de fact_payment a partir de stg_payments (traduzindo o contrato para contract_sk e a data para date_sk) de um jeito que possa rodar duas vezes seguidas sem erro e sem duplicar nada.',
      lesson: {
        title: 'Idempotência e ON CONFLICT',
        body: 'Um script idempotente produz o mesmo resultado rodando uma ou dez vezes. No Postgres, INSERT … ON CONFLICT (chave) DO NOTHING ignora as linhas cuja chave já existe; DO UPDATE SET … atualiza a linha existente. No SQL Server, o mesmo papel é do MERGE ou de um INSERT com WHERE NOT EXISTS.',
        example:
          'INSERT INTO fact_sale (sale_id, amount)\nSELECT sale_id, amount FROM stg_sales\nON CONFLICT (sale_id) DO NOTHING;',
      },
      setup: `${EMPTY_MODEL}\n${FILL_DIM_DATE}\n${LOAD_DIM_PRODUCER}\n${LOAD_DIM_CONTRACT}`,
      tables: TABLES,
      solution: IDEMPOTENT_PAYMENTS,
      verify: PAYMENTS_BY_KEY,
      idempotent: true,
      check: {},
      hints: [
        "A carga em si: INSERT INTO fact_payment (payment_id, contract_sk, date_sk, amount) SELECT p.payment_id, c.contract_sk, to_char(p.paid_at, 'YYYYMMDD')::integer, p.amount FROM stg_payments p JOIN dim_contract c ON c.contract_number = p.contract_number.",
        'Para poder rodar de novo, termine com ON CONFLICT (payment_id) DO NOTHING.',
        IDEMPOTENT_PAYMENTS,
      ],
      xp: 225,
      clue: {
        title: 'Pode cair',
        body: 'Rodando uma ou duas vezes, fact_payment fica com os mesmos 1.201 pagamentos. Agora a carga pode cair à vontade.',
      },
    },
    {
      id: 's4-full-load',
      title: 'A carga completa',
      concepts: ['Script de carga', 'Tudo junto'],
      boss: true,
      briefing: [
        {
          from: 'bianca',
          text: 'O script que vai rodar toda noite: calendário, produtores, contratos, entregas e pagamentos, nessa ordem, do modelo vazio até o fim.',
        },
        { from: 'bianca', text: 'E ele vai rodar duas vezes na correção. Sem ajuda.' },
      ],
      task: 'Num só script, carregue o modelo vazio inteiro: dim_date (1/9/2025 a 31/7/2026), dim_producer, dim_contract, fact_delivery e fact_payment, com as mesmas regras das missões anteriores. O script precisa poder rodar duas vezes seguidas sem erro e sem mudar o resultado.',
      lesson: {
        title: 'Ordem e idempotência',
        body: 'Uma carga completa segue a ordem das chaves estrangeiras: primeiro o que é referenciado (dimensões), depois quem referencia (fatos). Cada passo com ON CONFLICT na sua chave torna o script inteiro seguro para rodar de novo.',
        example: 'INSERT INTO dim_a … ON CONFLICT (chave) DO NOTHING;\nINSERT INTO dim_b … ON CONFLICT (chave) DO NOTHING;\nINSERT INTO fact_c … ON CONFLICT (chave) DO NOTHING;',
      },
      setup: EMPTY_MODEL,
      tables: TABLES,
      solution: IDEMPOTENT_LOAD_SQL,
      verify: LOAD_SUMMARY,
      idempotent: true,
      check: {},
      hints: [],
      xp: 500,
      clue: {
        title: 'O data warehouse no ar',
        body: '334 dias, 120 produtores, 300 contratos, 3.768 entregas e 1.201 pagamentos, carregados por um script que pode rodar quantas vezes for preciso.',
      },
    },
  ],
  epilogue: [
    { from: 'bianca', text: 'Carga feita, e a quarentena fecha a conta. É um data warehouse de verdade.' },
    { from: 'valdir', text: 'A balança não para. Amanhã já tem pesagem nova, e pesagem corrigida.' },
    { from: 'bianca', text: 'Por isso ninguém recarrega tudo toda noite. Amanhã: carga incremental.' },
  ],
}

