import type { Chapter } from '../../engine/types'
import {
  AFTER_INCREMENT,
  CHANGES_DOCS,
  CLOSE_VERSIONS,
  HISTORY_BY_KEY,
  HISTORY_DOCS,
  HISTORY_TABLE,
  OPEN_VERSIONS,
  SCD_RUN,
} from './history'
import { WATERMARK_DOCS } from './incremental'
import { ALL_MODEL_DOCS, STAGING_DOCS } from './warehouse'

const BASE_TABLES = [...STAGING_DOCS, ...ALL_MODEL_DOCS, WATERMARK_DOCS, CHANGES_DOCS]
const WITH_HISTORY = [...BASE_TABLES, HISTORY_DOCS]

const REAL_CHANGES = `SELECT c.document, c.changed_at::date AS mudou_em
FROM raw_producer_changes c
JOIN dim_producer p ON p.document = c.document
WHERE (p.name, p.city, p.state) IS DISTINCT FROM (c.name, c.city, c.state)`

const HISTORY_CHECK = `SELECT 'estrutura' AS parte, (SELECT string_agg(column_name || ' ' || data_type, ', ' ORDER BY column_name) FROM information_schema.columns WHERE table_name = 'dim_producer_history') AS valor
UNION ALL SELECT 'indice parcial', (SELECT COUNT(*)::text FROM pg_indexes WHERE tablename = 'dim_producer_history' AND indexdef ILIKE '%unique%' AND indexdef ILIKE '%where%is_current%')
UNION ALL SELECT 'versões', (SELECT COUNT(*) || ' / ' || COUNT(*) FILTER (WHERE is_current) || ' / ' || MIN(valid_from) || ' / ' || MAX(valid_to) FROM dim_producer_history)
UNION ALL SELECT 'conteúdo', (SELECT md5(string_agg(p.document || h.name || COALESCE(h.city, '') || h.state, ',' ORDER BY p.document)) FROM dim_producer_history h JOIN dim_producer p ON p.producer_sk = h.producer_sk)`

const AS_OF = `SELECT h.state, SUM(f.net_kg) AS kg
FROM fact_delivery f
JOIN dim_contract c ON c.contract_sk = f.contract_sk
JOIN dim_producer_history h
  ON h.producer_sk = c.producer_sk
 AND f.weighed_at::date >= h.valid_from
 AND f.weighed_at::date < h.valid_to
GROUP BY h.state`

export const CHAPTER_6: Chapter = {
  id: 'safra-6',
  number: 6,
  title: 'Histórico',
  synopsis:
    'Terça, 14 de julho. O novo portal do produtor mandou alterações de cadastro: gente que mudou de cidade, empresa que trocou de nome. Se o data warehouse simplesmente sobrescrever, todo relatório do passado muda junto. Ele precisa lembrar.',
  missions: [
    {
      id: 's6-real-changes',
      title: 'Mudou mesmo?',
      concepts: ['IS DISTINCT FROM'],
      briefing: [
        {
          from: 'bianca',
          text: 'O portal manda tudo que o produtor salvou, inclusive quando ele só abriu o formulário e salvou de novo. Antes de criar versão nova, vê o que mudou de verdade.',
        },
        { from: 'bianca', text: 'Cuidado com cidade em branco: em SQL, NULL comparado com qualquer coisa não é verdadeiro nem falso.' },
      ],
      task: 'Liste o documento e a data da alteração (changed_at como date) das alterações de raw_producer_changes em que nome, cidade ou estado são diferentes do que está em dim_producer, tratando NULL como um valor comparável.',
      lesson: {
        title: 'IS DISTINCT FROM',
        body: 'a <> b devolve NULL quando um dos lados é NULL, e a linha some do WHERE sem aviso. a IS DISTINCT FROM b trata NULL como um valor: NULL é diferente de \'Sorriso\' e igual a NULL. Dá para comparar várias colunas de uma vez com linhas: (a, b, c) IS DISTINCT FROM (x, y, z).',
        example: "SELECT *\nFROM stg_customers s\nJOIN dim_customer d ON d.tax_id = s.tax_id\nWHERE (d.email, d.phone) IS DISTINCT FROM (s.email, s.phone);",
      },
      setup: AFTER_INCREMENT,
      tables: BASE_TABLES,
      solution: REAL_CHANGES,
      check: {},
      hints: [
        'FROM raw_producer_changes c JOIN dim_producer p ON p.document = c.document.',
        'No WHERE: (p.name, p.city, p.state) IS DISTINCT FROM (c.name, c.city, c.state).',
        `${REAL_CHANGES};`,
      ],
      xp: 200,
      clue: {
        title: 'Doze de quinze',
        body: 'Das 15 alterações recebidas, 12 mudam alguma coisa: 9 produtores mudaram de cidade e estado, e 3 mudaram de nome. As outras 3 repetem o que já estava cadastrado.',
      },
    },
    {
      id: 's6-history-table',
      title: 'Uma tabela que lembra',
      concepts: ['SCD tipo 2', 'Índice único parcial'],
      briefing: [
        {
          from: 'bianca',
          text: 'Cada produtor vai ter versões: de quando até quando cada cadastro valeu. A versão atual vale até 9999-12-31 e tem is_current verdadeiro.',
        },
        {
          from: 'bianca',
          text: 'E um produtor nunca pode ter duas versões atuais. Isso a gente garante com um índice único parcial, não com boa vontade.',
        },
      ],
      task: "Crie dim_producer_history como no diagrama, crie um índice único em producer_sk só para as linhas com is_current verdadeiro, e carregue a primeira versão de cada produtor a partir de dim_producer, válida de 2000-01-01 até 9999-12-31 e atual.",
      lesson: {
        title: 'Dimensão de mudança lenta tipo 2',
        body: 'No tipo 1, a mudança sobrescreve o valor antigo e o passado se perde. No tipo 2, cada mudança fecha a versão vigente (valid_to) e abre uma nova (valid_from), e os fatos antigos continuam ligados ao que valia na época. CREATE UNIQUE INDEX … WHERE condição cria um índice único que só vale para as linhas que passam na condição.',
        example: 'CREATE UNIQUE INDEX one_current ON dim_customer_history (customer_sk) WHERE is_current;',
      },
      setup: AFTER_INCREMENT,
      tables: BASE_TABLES,
      diagram: [ALL_MODEL_DOCS[0]!, HISTORY_DOCS],
      solution: HISTORY_TABLE,
      verify: HISTORY_CHECK,
      check: {},
      hints: [
        'O CREATE TABLE segue o diagrama: history_sk serial PRIMARY KEY, producer_sk integer NOT NULL REFERENCES dim_producer (producer_sk), e as colunas de nome, cidade, estado e vigência.',
        "CREATE UNIQUE INDEX one_current_version ON dim_producer_history (producer_sk) WHERE is_current; e depois INSERT … SELECT producer_sk, name, city, state, DATE '2000-01-01', DATE '9999-12-31', true FROM dim_producer.",
        HISTORY_TABLE,
      ],
      xp: 225,
      clue: {
        title: 'Cento e vinte versões',
        body: 'Cada produtor começa com uma versão, aberta e atual. A partir de agora, mudar um cadastro vai acrescentar linhas, não apagar.',
      },
    },
    {
      id: 's6-close',
      title: 'Fechando a versão antiga',
      concepts: ['UPDATE … FROM', 'Encerrar vigência'],
      briefing: [
        { from: 'bianca', text: 'Primeiro passo de toda mudança: a versão atual deixa de valer no dia da alteração.' },
        { from: 'sonia', text: 'Só para quem mudou de verdade. Quem só salvou de novo continua como está.' },
      ],
      task: 'Com dim_producer_history já criada e carregada, encerre a versão atual dos produtores que mudaram de verdade: valid_to recebe a data da alteração e is_current vira falso.',
      lesson: {
        title: 'Encerrando uma versão',
        body: 'Fechar uma versão é um UPDATE na linha atual: valid_to ganha a data da mudança e is_current vira falso. O filtro de mudança real (IS DISTINCT FROM) evita criar histórico para alterações que não mudam nada.',
        example:
          'UPDATE dim_customer_history h\nSET valid_to = s.changed_at, is_current = false\nFROM stg_customer_changes s\nWHERE h.customer_sk = s.customer_sk AND h.is_current\n  AND (h.email) IS DISTINCT FROM (s.email);',
      },
      setup: `${AFTER_INCREMENT}\n${HISTORY_TABLE}`,
      tables: WITH_HISTORY,
      solution: CLOSE_VERSIONS,
      verify: HISTORY_BY_KEY,
      check: {},
      hints: [
        'UPDATE dim_producer_history h SET valid_to = c.changed_at::date, is_current = false FROM raw_producer_changes c JOIN dim_producer p ON p.document = c.document …',
        'WHERE h.producer_sk = p.producer_sk AND h.is_current AND (h.name, h.city, h.state) IS DISTINCT FROM (c.name, c.city, c.state).',
        CLOSE_VERSIONS,
      ],
      xp: 225,
      clue: {
        title: 'Doze versões encerradas',
        body: 'Doze produtores agora não têm versão atual. Por um instante, o data warehouse sabe quem eles eram, mas não quem são.',
      },
    },
    {
      id: 's6-open',
      title: 'Abrindo a versão nova',
      concepts: ['INSERT com NOT EXISTS'],
      briefing: [
        { from: 'bianca', text: 'Agora a versão nova de quem ficou sem versão atual, valendo a partir do dia da mudança.' },
      ],
      task: 'Com as versões antigas já encerradas, insira em dim_producer_history a versão nova de cada produtor que está sem versão atual: os dados da alteração, valid_from na data da alteração, valid_to 9999-12-31 e is_current verdadeiro.',
      lesson: {
        title: 'Abrindo uma versão',
        body: 'Depois de fechar, abrir: um INSERT com os dados novos, vigentes a partir da data da mudança. Escolher quem recebe versão nova por "não tem versão atual" (NOT EXISTS) amarra os dois passos e evita versões duplicadas.',
        example:
          "INSERT INTO dim_customer_history (customer_sk, email, valid_from, valid_to, is_current)\nSELECT s.customer_sk, s.email, s.changed_at, DATE '9999-12-31', true\nFROM stg_customer_changes s\nWHERE NOT EXISTS (SELECT 1 FROM dim_customer_history h WHERE h.customer_sk = s.customer_sk AND h.is_current);",
      },
      setup: `${AFTER_INCREMENT}\n${HISTORY_TABLE}\n${CLOSE_VERSIONS}`,
      tables: WITH_HISTORY,
      solution: OPEN_VERSIONS,
      verify: HISTORY_BY_KEY,
      check: {},
      hints: [
        "INSERT INTO dim_producer_history (producer_sk, name, city, state, valid_from, valid_to, is_current) SELECT p.producer_sk, c.name, c.city, c.state, c.changed_at::date, DATE '9999-12-31', true FROM raw_producer_changes c JOIN dim_producer p ON p.document = c.document …",
        'WHERE NOT EXISTS (SELECT 1 FROM dim_producer_history h WHERE h.producer_sk = p.producer_sk AND h.is_current).',
        OPEN_VERSIONS,
      ],
      xp: 225,
      clue: {
        title: 'Cento e trinta e duas linhas',
        body: '120 produtores, 132 versões: os 12 que mudaram têm o passado e o presente guardados lado a lado.',
      },
    },
    {
      id: 's6-as-of',
      title: 'Como era na época',
      concepts: ['JOIN por vigência'],
      briefing: [
        {
          from: 'sonia',
          text: 'O relatório de entregas por estado. Se um produtor de Mato Grosso do Sul se mudou para Minas em março, as entregas de janeiro são de Mato Grosso do Sul.',
        },
        { from: 'bianca', text: 'Liga cada entrega à versão do produtor que valia no dia da pesagem.' },
      ],
      task: 'Some net_kg das entregas por estado do produtor na data da pesagem, usando a versão de dim_producer_history vigente naquele dia (valid_from até o dia anterior a valid_to).',
      lesson: {
        title: 'Point-in-time join',
        body: 'Com histórico, o JOIN com a dimensão ganha uma condição de tempo: data_do_fato >= valid_from AND data_do_fato < valid_to. Cada fato encontra exatamente uma versão, a que valia no dia. Trocar essa condição por is_current reescreve o passado com o cadastro de hoje.',
        example:
          'SELECT h.region, SUM(f.amount)\nFROM fact_sale f\nJOIN dim_customer_history h\n  ON h.customer_sk = f.customer_sk\n AND f.sold_on >= h.valid_from AND f.sold_on < h.valid_to\nGROUP BY h.region;',
      },
      setup: `${AFTER_INCREMENT}\n${HISTORY_TABLE}\n${CLOSE_VERSIONS}\n${OPEN_VERSIONS}`,
      tables: WITH_HISTORY,
      solution: AS_OF,
      check: {},
      hints: [
        'O caminho é fact_delivery → dim_contract (contract_sk) → dim_producer_history (producer_sk).',
        'No JOIN com o histórico, acrescente AND f.weighed_at::date >= h.valid_from AND f.weighed_at::date < h.valid_to, e agrupe por h.state.',
        `${AS_OF};`,
      ],
      xp: 250,
      clue: {
        title: 'O passado no lugar',
        body: 'Pelo cadastro de hoje, Mato Grosso do Sul teria entregue quase 2.500 toneladas a mais do que entregou de fato. Com o histórico, cada tonelada fica no estado onde foi colhida.',
      },
    },
    {
      id: 's6-scd-run',
      title: 'O histórico de toda noite',
      concepts: ['SCD 2 idempotente', 'Tudo junto'],
      boss: true,
      briefing: [
        {
          from: 'bianca',
          text: 'O script que roda depois da carga incremental: fecha o que mudou, abre o novo, numa transação. Se rodar de novo, não pode criar versão nenhuma.',
        },
        { from: 'bianca', text: 'Duas execuções seguidas na correção. Sem ajuda.' },
      ],
      task: 'Com dim_producer_history carregada só com as versões iniciais, aplique as alterações de raw_producer_changes como SCD tipo 2 (fechar e abrir versões, só para mudanças reais) numa transação. O script precisa poder rodar duas vezes seguidas sem mudar o resultado.',
      lesson: {
        title: 'Fechar, abrir, repetir',
        body: 'Fechar só o que mudou de verdade e abrir só para quem ficou sem versão atual torna o processo idempotente por natureza: na segunda vez, as versões atuais já batem com as alterações e nada acontece. O índice único parcial é a rede de segurança se algo der errado.',
        example: 'BEGIN;\nUPDATE … -- fecha versões que mudaram\nINSERT … -- abre versões para quem ficou sem atual\nCOMMIT;',
      },
      setup: `${AFTER_INCREMENT}\n${HISTORY_TABLE}`,
      tables: WITH_HISTORY,
      solution: SCD_RUN,
      verify: HISTORY_BY_KEY,
      idempotent: true,
      check: {},
      hints: [],
      xp: 500,
      clue: {
        title: 'Memória permanente',
        body: 'O data warehouse agora guarda o passado de cada produtor, e o processo que mantém esse passado pode rodar toda noite sem inventar versão nenhuma.',
      },
    },
  ],
  epilogue: [
    { from: 'sonia', text: 'Pela primeira vez, o relatório de março continua igual quando eu abro em julho.' },
    { from: 'bianca', text: 'Falta uma coisa para o data warehouse ir para a diretoria: provar que ele bate com o financeiro.' },
    { from: 'sonia', text: 'E se não bater?' },
    { from: 'bianca', text: 'Aí a gente descobre por quê. Amanhã: fechamento.' },
  ],
}
