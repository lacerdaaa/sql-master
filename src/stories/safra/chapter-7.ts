import type { Chapter } from '../../engine/types'
import {
  BOARD_REPORT,
  CLOSING,
  DUPLICATE_PAYMENTS,
  EXPECTED,
  PAID,
  RECONCILIATION,
  RECONCILIATION_VIEW,
  VIEW_DOCS,
} from './closing'
import { AFTER_INCREMENT, CHANGES_DOCS } from './history'
import { WATERMARK_DOCS } from './incremental'
import { ALL_MODEL_DOCS, STAGING_DOCS } from './warehouse'

const TABLES = [...STAGING_DOCS, ...ALL_MODEL_DOCS, WATERMARK_DOCS, CHANGES_DOCS]

const STATUS_COUNT = `WITH r AS (\n${RECONCILIATION}\n)\nSELECT status, COUNT(*) FROM r GROUP BY status`

const VIEW_CHECK = `SELECT 'tipo' AS parte, (SELECT relkind::text FROM pg_class WHERE relname = 'vw_reconciliation') AS valor
UNION ALL SELECT status, COUNT(*) || ' / ' || ROUND(SUM(diferenca)) FROM vw_reconciliation GROUP BY status`

const MATVIEW_CHECK = `SELECT 'tipo' AS parte, (SELECT relkind::text FROM pg_class WHERE relname = 'mv_board_report') AS valor
UNION ALL SELECT year || '-' || month || ' ' || commodity, ROUND(toneladas, 3) || ' / ' || cargas FROM mv_board_report`

export const CHAPTER_7: Chapter = {
  id: 'safra-7',
  number: 7,
  title: 'Fechamento',
  synopsis:
    'Quarta, 15 de julho. O data warehouse tem entregas, pagamentos, histórico e carga diária. Antes de ir para a diretoria, ele precisa passar no teste que importa: bater com o financeiro. E, se não bater, explicar cada real de diferença.',
  missions: [
    {
      id: 's7-expected',
      title: 'Quanto era devido',
      concepts: ['date_trunc', 'Regra de negócio no cálculo'],
      briefing: [
        {
          from: 'sonia',
          text: 'A regra do financeiro: o produtor recebe pelo peso líquido, em sacas de 60 kg, ao preço do contrato. Fecho por contrato e por mês de entrega.',
        },
        { from: 'bianca', text: 'Então o valor devido é peso em kg vezes preço por saca, dividido por 60. Arredondado a centavos.' },
      ],
      task: "Para cada contrato e mês de entrega (date_trunc('month', weighed_at) como date), mostre contract_number, o mês e o valor devido: soma de net_kg vezes price_per_bag dividido por 60, arredondado a 2 casas.",
      lesson: {
        title: 'date_trunc',
        body: "date_trunc('month', timestamp) corta a data no começo do mês (2026-03-17 14:20 vira 2026-03-01 00:00); também aceita 'day', 'week', 'year'. É o jeito usual de agrupar por mês. Regras de cálculo do negócio, como sacas de 60 kg, devem aparecer explícitas na consulta.",
        example: "SELECT date_trunc('month', sold_at)::date AS mes, SUM(amount)\nFROM fact_sale f\nGROUP BY 1;",
      },
      setup: AFTER_INCREMENT,
      tables: TABLES,
      solution: EXPECTED,
      check: {},
      hints: [
        "Junte fact_delivery com dim_contract e agrupe por contract_number e date_trunc('month', f.weighed_at)::date.",
        'O valor é ROUND(SUM(f.net_kg) * c.price_per_bag / 60, 2); como o preço é do contrato, inclua c.price_per_bag no GROUP BY.',
        `${EXPECTED};`,
      ],
      xp: 200,
      clue: {
        title: 'Uma conta por contrato e mês',
        body: 'O data warehouse sabe quanto cada contrato deveria ter recebido em cada mês. Agora é olhar o que o financeiro pagou.',
      },
    },
    {
      id: 's7-paid',
      title: 'Quanto foi pago',
      concepts: ['Aritmética de datas'],
      briefing: [
        { from: 'sonia', text: 'Eu pago no mês seguinte: as entregas de março são pagas em abril. Para comparar, cada pagamento tem que voltar um mês.' },
      ],
      task: "Para cada contrato e mês de referência (o mês do pagamento menos um mês, como date), mostre contract_number, o mês de referência e a soma paga, usando fact_payment, dim_contract e dim_date.",
      lesson: {
        title: 'Alinhando calendários',
        body: "Fatos de processos diferentes raramente acontecem no mesmo dia. Para comparar, um dos lados precisa ser deslocado para o calendário do outro: date_trunc('month', data) - INTERVAL '1 month' leva o pagamento ao mês das entregas que ele quita.",
        example: "SELECT (date_trunc('month', paid_on) - INTERVAL '1 month')::date AS mes_ref, SUM(amount)\nFROM fact_payment\nGROUP BY 1;",
      },
      setup: AFTER_INCREMENT,
      tables: TABLES,
      solution: PAID,
      check: {},
      hints: [
        'A data do pagamento está em dim_date.full_date, pelo date_sk.',
        "O mês de referência é (date_trunc('month', d.full_date) - INTERVAL '1 month')::date. Agrupe por ele e pelo contrato.",
        `${PAID};`,
      ],
      xp: 200,
      clue: {
        title: 'Dois lados da mesma conta',
        body: 'Devido de um lado, pago do outro, ambos por contrato e mês de entrega. A diretoria só quer saber uma coisa: batem?',
      },
    },
    {
      id: 's7-recon',
      title: 'Bate ou não bate',
      concepts: ['FULL OUTER JOIN', 'COALESCE'],
      briefing: [
        {
          from: 'bianca',
          text: 'Pode ter mês devido sem pagamento e pagamento sem entrega no data warehouse. Um JOIN normal esconderia os dois casos. Aqui é FULL OUTER JOIN.',
        },
        { from: 'sonia', text: 'Diferença de até R$ 1 é arredondamento. Isso eu considero ok.' },
      ],
      task: "Compare devido e pago por contrato e mês com FULL OUTER JOIN e classifique cada par: 'sem pagamento' (não há pago), 'pago sem entrega' (não há devido), 'ok' (diferença de até R$ 1), 'pago a mais' ou 'pago a menos'. Mostre cada status e quantos pares há nele.",
      lesson: {
        title: 'FULL OUTER JOIN',
        body: 'FULL OUTER JOIN mantém as linhas dos dois lados: as que casam vêm juntas; as que não casam vêm com NULL do lado que faltou. É a ferramenta de conciliação: mostra o que existe só de um lado. COALESCE(a, b) devolve o primeiro valor não nulo, útil para juntar as chaves e tratar ausência como zero.',
        example:
          'SELECT COALESCE(a.id, b.id) AS id, COALESCE(a.total, 0) - COALESCE(b.total, 0) AS diferenca\nFROM sistema_a a\nFULL OUTER JOIN sistema_b b ON b.id = a.id;',
      },
      setup: AFTER_INCREMENT,
      tables: TABLES,
      solution: STATUS_COUNT,
      check: {},
      hints: [
        'Coloque as consultas das duas missões anteriores em CTEs (expected e paid) e faça expected e FULL OUTER JOIN paid p ON p.contract_number = e.contract_number AND p.mes = e.mes.',
        "O status é um CASE: WHEN p.pago IS NULL THEN 'sem pagamento' WHEN e.devido IS NULL THEN 'pago sem entrega' WHEN ABS(p.pago - e.devido) <= 1 THEN 'ok' WHEN p.pago > e.devido THEN 'pago a mais' ELSE 'pago a menos'. Conte por status.",
        `${STATUS_COUNT};`,
      ],
      xp: 225,
      clue: {
        title: 'Não bate',
        body: '1.223 pares batem. 109 ainda não foram pagos, todos de julho, e isso é normal. Mas há 195 pares pagos a mais e 22 pagos sem nenhuma entrega no data warehouse. E nenhum pago a menos.',
      },
    },
    {
      id: 's7-duplicates',
      title: 'Pago duas vezes',
      concepts: ['Self join', 'Janela de datas'],
      briefing: [
        {
          from: 'sonia',
          text: 'Pagamento a mais, sempre a mais, nunca a menos. A primeira coisa que eu olharia: pagamento repetido. Mesmo contrato, mesmo valor, dias depois.',
        },
        { from: 'bianca', text: 'Atenção ao "dias depois". Valor igual meses depois pode ser coincidência.' },
      ],
      task: 'Encontre pares de pagamentos do mesmo contrato e com o mesmo valor, feitos com no máximo 5 dias de diferença. Mostre o payment_id do primeiro, o do repetido, o contrato e o valor.',
      lesson: {
        title: 'Duplicidade com janela',
        body: 'Um self join da tabela com ela mesma acha pares: b.payment_id > a.payment_id evita comparar a linha com ela mesma e contar o par duas vezes. Igualdade de valor sozinha engana; uma janela de tempo (diferença entre as datas) separa o lançamento repetido da coincidência.',
        example:
          'SELECT a.id, b.id\nFROM transfers a\nJOIN transfers b ON b.account = a.account AND b.amount = a.amount AND b.id > a.id\nWHERE b.made_on - a.made_on BETWEEN 0 AND 2;',
      },
      setup: AFTER_INCREMENT,
      tables: TABLES,
      solution: DUPLICATE_PAYMENTS,
      check: {},
      hints: [
        'FROM fact_payment a JOIN fact_payment b ON b.contract_sk = a.contract_sk AND b.amount = a.amount AND b.payment_id > a.payment_id.',
        'Traga as datas com dim_date (uma vez para cada lado) e filtre WHERE db.full_date - da.full_date BETWEEN 0 AND 5. O contrato vem de dim_contract.',
        `${DUPLICATE_PAYMENTS};`,
      ],
      xp: 250,
      clue: {
        title: 'Seis vezes',
        body: 'Seis pagamentos saíram em dobro, de um a três dias depois do original: R$ 899.330,83 pagos a mais. Sem a janela de dias, um sétimo par apareceria, com cinco meses de distância: coincidência, não erro.',
      },
    },
    {
      id: 's7-view',
      title: 'A conciliação como view',
      concepts: ['CREATE VIEW'],
      briefing: [
        { from: 'sonia', text: 'Quero rodar essa conciliação todo mês sem pedir para ninguém. De preferência sem ver o SQL.' },
        { from: 'bianca', text: 'Uma view: a consulta fica guardada com um nome, e quem consulta vê uma tabela.' },
      ],
      task: 'Crie a view vw_reconciliation com a conciliação completa: contract_number, mes, devido, pago, diferenca (pago menos devido, tratando ausência como zero) e status, uma linha por contrato e mês.',
      lesson: {
        title: 'Views',
        body: 'CREATE VIEW nome AS SELECT … guarda a consulta, não os dados: toda vez que alguém faz SELECT na view, a consulta roda de novo sobre os dados atuais. Views escondem complexidade, dão nomes estáveis a regras de negócio e servem de contrato com quem consome os dados.',
        example: 'CREATE VIEW vw_active_customers AS\nSELECT * FROM dim_customer WHERE is_active;',
      },
      setup: AFTER_INCREMENT,
      tables: TABLES,
      solution: RECONCILIATION_VIEW,
      verify: VIEW_CHECK,
      check: {},
      hints: [
        'É CREATE VIEW vw_reconciliation AS seguido da consulta da conciliação, mas com todas as linhas, sem agrupar por status.',
        'As colunas: COALESCE(e.contract_number, p.contract_number), COALESCE(e.mes, p.mes), e.devido, p.pago, COALESCE(p.pago, 0) - COALESCE(e.devido, 0) e o CASE do status.',
        RECONCILIATION_VIEW,
      ],
      xp: 225,
      clue: {
        title: 'Conciliação com nome',
        body: 'A conciliação agora é vw_reconciliation. O financeiro consulta como se fosse uma tabela, e ela está sempre atualizada.',
      },
    },
    {
      id: 's7-matview',
      title: 'O relatório da diretoria',
      concepts: ['MATERIALIZED VIEW', 'REFRESH'],
      briefing: [
        {
          from: 'bianca',
          text: 'O painel da diretoria abre toda hora e mostra toneladas por mês e produto. Não precisa recalcular a cada clique: pode ser materializado e atualizado depois de cada carga.',
        },
      ],
      task: 'Crie a materialized view mv_board_report com year e month (de dim_date), commodity (de dim_contract), toneladas (soma de net_kg dividida por 1000.0) e cargas (quantidade de entregas), uma linha por ano, mês e commodity.',
      lesson: {
        title: 'Views materializadas',
        body: 'CREATE MATERIALIZED VIEW guarda o resultado da consulta em disco, como uma tabela: consultar é rápido, mas os dados ficam congelados até REFRESH MATERIALIZED VIEW nome, que recalcula tudo. É o meio-termo entre uma view (sempre atual, recalcula sempre) e uma tabela (rápida, mas alguém precisa mantê-la). No fim da carga noturna, um REFRESH deixa o painel em dia.',
        example: 'CREATE MATERIALIZED VIEW mv_sales_by_month AS\nSELECT date_trunc(\'month\', sold_at) AS mes, SUM(amount) FROM fact_sale GROUP BY 1;\n\nREFRESH MATERIALIZED VIEW mv_sales_by_month;',
      },
      setup: AFTER_INCREMENT,
      tables: TABLES,
      solution: BOARD_REPORT,
      verify: MATVIEW_CHECK,
      check: {},
      hints: [
        'CREATE MATERIALIZED VIEW mv_board_report AS SELECT … FROM fact_delivery f JOIN dim_date d … JOIN dim_contract c …',
        'As colunas: d.year, d.month, c.commodity, SUM(f.net_kg) / 1000.0 AS toneladas, COUNT(*) AS cargas, agrupando por d.year, d.month e c.commodity.',
        BOARD_REPORT,
      ],
      xp: 225,
      clue: {
        title: 'Junho, o mês da soja',
        body: 'O painel abre na hora. O maior mês da safra foi junho de 2026, com mais de 13 mil toneladas de soja.',
      },
    },
    {
      id: 's7-closing',
      title: 'Fechamento da safra',
      concepts: ['Explicar a diferença', 'Tudo junto'],
      boss: true,
      briefing: [
        {
          from: 'sonia',
          text: 'A diretoria vai perguntar uma coisa só: quanto pagamos, quanto devíamos, e onde está a diferença. Uma linha.',
        },
        { from: 'bianca', text: 'A conciliação já está numa view. Considere só os meses de entrega até junho. Sem ajuda.' },
      ],
      task: 'Com a view vw_reconciliation já criada, mostre numa linha, considerando só os meses de entrega anteriores a julho de 2026: o total pago, o total devido, a diferença (pago menos devido), o total dos pagamentos repetidos (mesmo contrato, mesmo valor, até 5 dias depois) e o restante da diferença depois de descontar os repetidos.',
      lesson: {
        title: 'Uma diferença explicada',
        body: 'Conciliar não é só achar a diferença: é decompô-la em causas conhecidas até o resto ser pequeno ou ter uma explicação. Cada causa vira uma consulta, e o fechamento soma as partes.',
        example: 'WITH r AS (SELECT * FROM vw_conciliacao),\n     causa_a AS (…)\nSELECT SUM(r.diferenca), (SELECT SUM(valor) FROM causa_a), …\nFROM r;',
      },
      setup: `${AFTER_INCREMENT}\n${RECONCILIATION_VIEW}`,
      tables: [...TABLES, VIEW_DOCS],
      solution: CLOSING,
      check: {},
      hints: [],
      xp: 500,
      clue: {
        title: 'Cada real com nome',
        body: 'Foram pagos R$ 11,7 milhões a mais do que o data warehouse mostra como devido. R$ 899 mil são pagamentos em dobro. Os outros R$ 10,8 milhões são as cargas que a balança registrou sem contrato válido, e que o financeiro pagou mesmo assim, mais as repesagens de junho. A quarentena do capítulo 4 tinha o endereço de cada uma.',
      },
    },
  ],
  epilogue: [
    { from: 'sonia', text: 'Os seis pagamentos em dobro já estão sendo cobrados de volta. E a quarentena vai ser revisada carga por carga.' },
    { from: 'valdir', text: 'E a balança vai parar de aceitar contrato em branco. A gente devia ter feito isso há anos.' },
    {
      from: 'bianca',
      text: 'Duas semanas atrás, três sistemas não conversavam. Hoje a empresa tem um data warehouse que bate com o financeiro, e explica quando não bate. Bom trabalho.',
    },
  ],
}
