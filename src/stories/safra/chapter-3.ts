import type { Chapter } from '../../engine/types'
import { STAGING_SQL } from './cleaning'
import {
  ALL_MODEL_DOCS,
  describeStructure,
  DIM_CONTRACT,
  DIM_DATE,
  DIM_PRODUCER,
  FACT_DELIVERY,
  FILL_DIM_DATE,
  LOAD_SQL,
  MODEL_DOCS,
  MODEL_SQL,
  STAGING_DOCS,
} from './warehouse'

const { dimProducer, dimContract, dimDate, factDelivery } = MODEL_DOCS

const READ_DIAGRAM =
  'SELECT p.state, c.commodity, SUM(f.net_kg) AS kg FROM fact_delivery f JOIN dim_contract c ON c.contract_sk = f.contract_sk JOIN dim_producer p ON p.producer_sk = c.producer_sk GROUP BY p.state, c.commodity'

const DIM_DATE_CHECK = `${describeStructure(['dim_date'])}
UNION ALL SELECT 'dim_date', 'dados', COUNT(*)::text, MIN(full_date)::text || ' ' || MAX(full_date)::text || ' ' || SUM(date_sk)::text || ' ' || SUM(weekday)::text || ' ' || SUM(month)::text FROM dim_date`

export const CHAPTER_3: Chapter = {
  id: 'safra-3',
  number: 3,
  title: 'Modelagem',
  synopsis:
    'Quarta, 8 de julho. A staging está limpa, mas ainda é um espelho das fontes. O data warehouse precisa de outra forma: fatos no centro, dimensões em volta, cada tabela com chaves que garantem que tudo se encaixa.',
  missions: [
    {
      id: 's3-grain',
      title: 'O grão do fato',
      concepts: ['Granularidade', 'COUNT(DISTINCT)'],
      briefing: [
        {
          from: 'bianca',
          text: 'Toda tabela de fatos começa por uma pergunta: o que é uma linha? Aqui, uma linha é uma pesagem. Isso é o grão.',
        },
        { from: 'bianca', text: 'Se o grão é a pesagem, ticket_id tem que ser único. Na staging, é?' },
      ],
      task: 'Em stg_scale_tickets, mostre numa linha o total de linhas e quantos ticket_id diferentes existem.',
      lesson: {
        title: 'Granularidade',
        body: 'O grão de uma tabela de fatos diz o que cada linha representa: uma venda, uma pesagem, um pagamento. Ele precisa ser dito com todas as letras antes de criar a tabela, porque define a chave e evita somar a mesma coisa duas vezes. Se COUNT(*) é maior que COUNT(DISTINCT chave_do_grão), há repetição.',
        example: 'SELECT COUNT(*) AS linhas, COUNT(DISTINCT order_id) AS pedidos\nFROM stg_orders;',
      },
      setup: STAGING_SQL,
      tables: STAGING_DOCS,
      solution: 'SELECT COUNT(*) AS linhas, COUNT(DISTINCT ticket_id) AS tickets FROM stg_scale_tickets',
      check: {},
      hints: [
        'São duas contagens na mesma consulta.',
        'COUNT(*) e COUNT(DISTINCT ticket_id).',
        'SELECT COUNT(*) AS linhas, COUNT(DISTINCT ticket_id) AS tickets FROM stg_scale_tickets;',
      ],
      xp: 150,
      clue: {
        title: 'Uma pesagem, uma linha',
        body: '4.030 linhas, 3.985 tickets. Na tabela de fatos, ticket_id vai ser chave primária: o próprio banco vai impedir que a mesma pesagem entre duas vezes.',
      },
    },
    {
      id: 's3-business-key',
      title: 'Quem é o produtor',
      concepts: ['Chave de negócio'],
      briefing: [
        { from: 'sonia', text: 'Para mim, produtor é CPF ou CNPJ. Código de sistema eu nem vejo.' },
        {
          from: 'bianca',
          text: 'Então a dimensão de produtores não pode ser uma linha por código. Compara: quantas linhas, quantos códigos e quantos documentos.',
        },
      ],
      task: 'Em stg_producers, mostre numa linha: o total de linhas, quantos producer_code diferentes e quantos document diferentes existem.',
      lesson: {
        title: 'Chave de negócio',
        body: 'A chave de negócio é o que identifica a coisa no mundo real (um CPF, uma placa, um número de contrato). Códigos de sistema mudam, se repetem ou se duplicam; a chave de negócio é o que a dimensão deve tornar única. Quem decide qual é a chave é o negócio, não o sistema.',
        example: 'SELECT COUNT(DISTINCT customer_code) AS codigos, COUNT(DISTINCT tax_id) AS pessoas\nFROM stg_customers;',
      },
      setup: STAGING_SQL,
      tables: STAGING_DOCS,
      solution:
        'SELECT COUNT(*) AS linhas, COUNT(DISTINCT producer_code) AS codigos, COUNT(DISTINCT document) AS documentos FROM stg_producers',
      check: {},
      hints: [
        'Três contagens na mesma consulta.',
        'COUNT(*), COUNT(DISTINCT producer_code) e COUNT(DISTINCT document).',
        'SELECT COUNT(*) AS linhas, COUNT(DISTINCT producer_code) AS codigos, COUNT(DISTINCT document) AS documentos FROM stg_producers;',
      ],
      xp: 150,
      clue: {
        title: 'Cento e vinte pessoas',
        body: '128 códigos, mas só 120 documentos. Na dimensão, cada produtor vai ser um documento, e os oito cadastros repetidos finalmente vão se juntar.',
      },
    },
    {
      id: 's3-dim-producer',
      title: 'A dimensão de produtores',
      concepts: ['Chave substituta', 'serial', 'UNIQUE'],
      briefing: [
        {
          from: 'bianca',
          text: 'No data warehouse, cada dimensão ganha uma chave própria, um número sem significado: a chave substituta. O documento continua lá, único, mas não é ele que os fatos vão referenciar.',
        },
        { from: 'bianca', text: 'O modelo está no diagrama. Só a tabela por enquanto: carregar é outro capítulo.' },
      ],
      task: 'Crie a tabela dim_producer exatamente como no diagrama: producer_sk como chave primária serial; document único e obrigatório; document_type, name e state obrigatórios; city opcional.',
      lesson: {
        title: 'Chave substituta',
        body: 'Uma chave substituta (surrogate key) é um inteiro gerado pelo banco, como serial, que identifica a linha dentro do data warehouse. Ela não muda quando o sistema de origem muda, é pequena para JOINs e permite guardar versões de uma mesma coisa. A chave de negócio fica ao lado, com UNIQUE, para que não entre duplicada.',
        example: 'CREATE TABLE dim_customer (\n  customer_sk serial PRIMARY KEY,\n  tax_id text NOT NULL UNIQUE,\n  name text NOT NULL\n);',
      },
      setup: STAGING_SQL,
      tables: STAGING_DOCS,
      diagram: [dimProducer],
      solution: DIM_PRODUCER,
      verify: describeStructure(['dim_producer']),
      check: {},
      hints: [
        'producer_sk serial PRIMARY KEY e document text NOT NULL UNIQUE.',
        'As outras colunas são text; só city não leva NOT NULL.',
        DIM_PRODUCER,
      ],
      xp: 200,
      clue: {
        title: 'Uma linha por pessoa',
        body: 'A dimensão de produtores está desenhada: chave substituta para os fatos, documento único para o negócio.',
      },
    },
    {
      id: 's3-dim-contract',
      title: 'Contratos ligados a produtores',
      concepts: ['FOREIGN KEY entre dimensões'],
      briefing: [
        { from: 'bianca', text: 'Todo contrato é de um produtor. No modelo, isso vira uma chave estrangeira para a chave substituta, não para o documento.' },
        { from: 'valdir', text: 'E o número do contrato continua sendo o que a balança e o financeiro conhecem.' },
      ],
      task: 'A dim_producer já existe. Crie dim_contract como no diagrama: contract_sk serial como chave primária; contract_number único e obrigatório; producer_sk obrigatório, referenciando dim_producer (producer_sk); e as demais colunas obrigatórias, com os tipos do diagrama.',
      lesson: {
        title: 'Ligando dimensões',
        body: 'REFERENCES tabela (coluna) cria uma chave estrangeira: o banco recusa um contrato com um producer_sk que não existe na dimensão de produtores. A tabela referenciada precisa existir antes, por isso a ordem dos CREATE TABLE importa.',
        example: 'CREATE TABLE dim_store (\n  store_sk serial PRIMARY KEY,\n  region_sk integer NOT NULL REFERENCES dim_region (region_sk)\n);',
      },
      setup: `${STAGING_SQL}\n${DIM_PRODUCER}`,
      tables: [...STAGING_DOCS, dimProducer],
      diagram: [dimProducer, dimContract],
      solution: DIM_CONTRACT,
      verify: describeStructure(['dim_contract']),
      check: {},
      hints: [
        'contract_sk serial PRIMARY KEY e contract_number text NOT NULL UNIQUE.',
        'producer_sk integer NOT NULL REFERENCES dim_producer (producer_sk); volume_tons numeric(12,2), price_per_bag numeric(10,2), signed_at date, todos NOT NULL.',
        DIM_CONTRACT,
      ],
      xp: 225,
      clue: {
        title: 'Contrato sem dono não entra',
        body: 'Com a chave estrangeira, é impossível existir no data warehouse um contrato apontando para um produtor que não existe.',
      },
    },
    {
      id: 's3-dim-date',
      title: 'O calendário',
      concepts: ['generate_series', 'Dimensão de datas'],
      briefing: [
        {
          from: 'sonia',
          text: 'Eu fecho tudo por mês. A diretoria quer ver por semana. O Valdir quer saber se sábado tem mais caminhão.',
        },
        {
          from: 'bianca',
          text: 'Dimensão de datas: um dia por linha, de 1º de setembro de 2025 a 31 de julho de 2026, com as partes da data já separadas. O Postgres gera os dias para você.',
        },
      ],
      task: "Crie dim_date como no diagrama e preencha com um dia por linha, de 2025-09-01 a 2026-07-31: date_sk no formato AAAAMMDD como integer, full_date, year, month, day e weekday (dia da semana ISO, 1 = segunda).",
      lesson: {
        title: 'generate_series e a dimensão de datas',
        body: "generate_series(início, fim, intervalo) gera uma linha por passo; com datas, gera um timestamp por dia. Dele saem as partes: EXTRACT(YEAR/MONTH/DAY/ISODOW FROM d), e to_char(d, 'YYYYMMDD') para a chave. Uma dimensão de datas pronta evita repetir esses cálculos em todo relatório, e inclui os dias sem nenhum fato.",
        example: "SELECT d::date, EXTRACT(ISODOW FROM d)\nFROM generate_series(DATE '2026-01-01', DATE '2026-01-07', INTERVAL '1 day') AS d;",
      },
      setup: STAGING_SQL,
      tables: STAGING_DOCS,
      diagram: [dimDate],
      solution: `${DIM_DATE}\n\n${FILL_DIM_DATE}`,
      verify: DIM_DATE_CHECK,
      check: {},
      hints: [
        'Primeiro o CREATE TABLE dim_date, com date_sk integer PRIMARY KEY e full_date date NOT NULL UNIQUE. Depois um INSERT INTO dim_date (…) SELECT … FROM generate_series(…) AS d.',
        "As colunas do SELECT: to_char(d, 'YYYYMMDD')::integer, d::date, EXTRACT(YEAR FROM d), EXTRACT(MONTH FROM d), EXTRACT(DAY FROM d) e EXTRACT(ISODOW FROM d).",
        `${DIM_DATE}\n\n${FILL_DIM_DATE}`,
      ],
      xp: 225,
      clue: {
        title: 'Trezentos e trinta e quatro dias',
        body: 'O calendário cobre a safra inteira, de setembro a julho: 334 dias, inclusive os domingos em que a balança não abriu.',
      },
    },
    {
      id: 's3-fact-delivery',
      title: 'O fato de entregas',
      concepts: ['Tabela de fatos', 'CHECK'],
      briefing: [
        { from: 'bianca', text: 'As dimensões existem. Agora o centro da estrela: uma linha por pesagem, apontando para o contrato e para o dia.' },
        { from: 'valdir', text: 'E peso líquido zero ou negativo é erro de balança. Não pode entrar.' },
      ],
      task: 'As três dimensões já existem. Crie fact_delivery como no diagrama: ticket_id como chave primária (o grão); contract_sk referenciando dim_contract; date_sk referenciando dim_date; net_kg obrigatório e maior que zero; moisture_pct e weighed_at obrigatórios.',
      lesson: {
        title: 'Tabela de fatos',
        body: 'A tabela de fatos guarda os eventos medidos (pesos, valores) e as chaves das dimensões que os descrevem. Ela é a maior tabela do modelo e a mais consultada. Chaves estrangeiras para todas as dimensões e um CHECK nas medidas fazem o próprio banco barrar dado ruim na carga.',
        example: 'CREATE TABLE fact_sale (\n  sale_id text PRIMARY KEY,\n  store_sk integer NOT NULL REFERENCES dim_store (store_sk),\n  amount numeric(12,2) NOT NULL CHECK (amount > 0)\n);',
      },
      setup: `${STAGING_SQL}\n${DIM_PRODUCER}\n${DIM_CONTRACT}\n${DIM_DATE}`,
      tables: [...STAGING_DOCS, dimProducer, dimContract, dimDate],
      diagram: [dimContract, dimDate, factDelivery],
      solution: FACT_DELIVERY,
      verify: describeStructure(['fact_delivery']),
      check: {},
      hints: [
        'ticket_id text PRIMARY KEY. As duas chaves estrangeiras: contract_sk integer NOT NULL REFERENCES dim_contract (contract_sk) e date_sk integer NOT NULL REFERENCES dim_date (date_sk).',
        'net_kg integer NOT NULL CHECK (net_kg > 0); moisture_pct numeric(4,1) NOT NULL; weighed_at timestamp NOT NULL.',
        FACT_DELIVERY,
      ],
      xp: 250,
      clue: {
        title: 'O centro da estrela',
        body: 'O fato de entregas está desenhado. Uma pesagem repetida, um contrato inexistente ou um peso negativo agora são recusados pelo banco, não descobertos no relatório.',
      },
    },
    {
      id: 's3-read-diagram',
      title: 'Lendo o diagrama',
      concepts: ['Ler um ERD', 'JOIN pelas chaves'],
      briefing: [
        {
          from: 'bianca',
          text: 'Carreguei uma versão de teste do modelo inteiro para você conferir. Antes de olhar qualquer documentação, abre o diagrama na aba Tabelas.',
        },
        { from: 'valdir', text: 'Quero saber quanto cada estado entregou de cada grão. Em quilos.' },
      ],
      task: 'Usando o diagrama do modelo, mostre para cada estado do produtor e cada commodity do contrato a soma de net_kg das entregas.',
      lesson: {
        title: 'Lendo um diagrama',
        body: 'Num diagrama entidade-relacionamento, cada caixa é uma tabela e cada linha liga uma chave estrangeira (FK) à chave primária (PK) que ela referencia. O lado com a bolinha é o "um"; o lado com a ponta aberta é o "muitos". Para ir de um fato a uma dimensão distante, siga as linhas: cada linha atravessada é um JOIN.',
        example: 'SELECT r.name, SUM(f.amount)\nFROM fact_sale f\nJOIN dim_store s ON s.store_sk = f.store_sk\nJOIN dim_region r ON r.region_sk = s.region_sk\nGROUP BY r.name;',
      },
      setup: `${STAGING_SQL}\n${MODEL_SQL}\n${LOAD_SQL}`,
      tables: [...STAGING_DOCS, ...ALL_MODEL_DOCS],
      diagram: ALL_MODEL_DOCS,
      solution: READ_DIAGRAM,
      check: {},
      hints: [
        'O caminho é fact_delivery → dim_contract (pelo contract_sk) → dim_producer (pelo producer_sk).',
        'Agrupe por p.state e c.commodity e some f.net_kg.',
        `${READ_DIAGRAM};`,
      ],
      xp: 250,
      clue: {
        title: 'Soja de Mato Grosso do Sul',
        body: 'A maior entrega da safra foi soja de Mato Grosso do Sul: mais de 14 mil toneladas. E nenhuma consulta precisou de regex, CASE ou conversão: o trabalho sujo ficou todo para trás.',
      },
    },
    {
      id: 's3-model',
      title: 'O modelo inteiro',
      concepts: ['DDL em ordem', 'Tudo junto'],
      boss: true,
      briefing: [
        {
          from: 'bianca',
          text: 'Amanhã a gente começa a carga de verdade. Hoje eu quero o script que cria o modelo inteiro do zero, as cinco tabelas, incluindo o fato de pagamentos.',
        },
        { from: 'bianca', text: 'Só o diagrama. Sem ajuda.' },
      ],
      task: 'Num só script, crie as cinco tabelas do diagrama, com as chaves primárias, chaves únicas, chaves estrangeiras e regras de cada uma: dim_producer, dim_contract, dim_date, fact_delivery e fact_payment. O valor de fact_payment é obrigatório e maior que zero.',
      lesson: {
        title: 'A ordem do DDL',
        body: 'Uma tabela só pode referenciar outra que já existe. Num script de modelo, as dimensões vêm primeiro (e, entre elas, as referenciadas antes das que referenciam), depois os fatos. Ler o diagrama da esquerda para a direita dá essa ordem.',
        example: 'CREATE TABLE dim_a (…);\nCREATE TABLE dim_b (… REFERENCES dim_a …);\nCREATE TABLE fact_c (… REFERENCES dim_a …, … REFERENCES dim_b …);',
      },
      setup: STAGING_SQL,
      tables: STAGING_DOCS,
      diagram: ALL_MODEL_DOCS,
      solution: MODEL_SQL,
      verify: describeStructure(['dim_producer', 'dim_contract', 'dim_date', 'fact_delivery', 'fact_payment']),
      check: {},
      hints: [],
      xp: 450,
      clue: {
        title: 'A estrela completa',
        body: 'Cinco tabelas, cinco chaves primárias, cinco chaves estrangeiras. O data warehouse existe, ainda vazio, esperando a primeira carga.',
      },
    },
  ],
  epilogue: [
    { from: 'bianca', text: 'O desenho está pronto. Tudo que entrar aqui vai ter que respeitar essas regras.' },
    { from: 'valdir', text: 'Inclusive as pesagens repetidas e os contratos digitados errado?' },
    { from: 'bianca', text: 'Principalmente elas. Amanhã a gente carrega, e vê o que fica de fora.' },
  ],
}

