import type { Chapter } from '../../engine/types'
import {
  ADVANCE_WATERMARK,
  AFTER_JULY_BATCH,
  INCREMENTAL_SQL,
  MERGE_DELIVERIES,
  NEW_SINCE_WATERMARK,
  WATERMARK_DOCS,
} from './incremental'
import { ALL_MODEL_DOCS, STAGING_DOCS } from './warehouse'

const TABLES = [...STAGING_DOCS, ...ALL_MODEL_DOCS, WATERMARK_DOCS]

const WHATS_NEW = `SELECT COUNT(*) FROM stg_scale_tickets t WHERE ${NEW_SINCE_WATERMARK}`

const NEW_OR_FIX = `SELECT CASE WHEN EXISTS (SELECT 1 FROM fact_delivery f WHERE f.ticket_id = t.ticket_id) THEN 'correção' ELSE 'nova' END AS tipo, COUNT(*)
FROM stg_scale_tickets t
WHERE ${NEW_SINCE_WATERMARK}
GROUP BY 1`

const WHAT_CHANGED = `SELECT t.ticket_id, f.net_kg AS antes, t.net_kg AS depois
FROM stg_scale_tickets t
JOIN fact_delivery f ON f.ticket_id = t.ticket_id
WHERE ${NEW_SINCE_WATERMARK}`

const DELIVERIES_BY_KEY =
  'SELECT f.ticket_id, c.contract_number, f.date_sk, f.net_kg, f.moisture_pct, f.weighed_at FROM fact_delivery f JOIN dim_contract c ON c.contract_sk = f.contract_sk'

const AFTER_INCREMENT = `SELECT
  (SELECT last_loaded_at FROM etl_watermark WHERE table_name = 'fact_delivery') AS marca,
  (SELECT COUNT(*) || ' / ' || SUM(net_kg) FROM fact_delivery) AS entregas`

const FULL_INCREMENT = `SELECT
  (SELECT last_loaded_at FROM etl_watermark WHERE table_name = 'fact_delivery') AS marca,
  (SELECT COUNT(*) || ' / ' || SUM(net_kg) FROM fact_delivery) AS entregas,
  (SELECT COUNT(*) || ' / ' || SUM(amount) FROM fact_payment) AS pagamentos,
  (SELECT md5(string_agg(ticket_id || ':' || net_kg, ',' ORDER BY ticket_id)) FROM fact_delivery) AS assinatura`

export const CHAPTER_5: Chapter = {
  id: 'safra-5',
  number: 5,
  title: 'Carga incremental',
  synopsis:
    'Segunda, 13 de julho. O data warehouse está no ar desde quinta, e a balança não parou. Chegou um lote novo, com pesagens de julho e algumas de junho corrigidas. Recarregar tudo toda noite não escala: é hora de carregar só o que mudou.',
  missions: [
    {
      id: 's5-whats-new',
      title: 'O que chegou desde a última carga',
      concepts: ['Marca d’água'],
      briefing: [
        {
          from: 'bianca',
          text: 'A primeira carga anotou em etl_watermark até que loaded_at ela foi. Tudo que chegou depois disso é novo para o data warehouse.',
        },
        { from: 'bianca', text: 'A staging já foi refeita com o lote novo. Quantas pesagens chegaram?' },
      ],
      task: "Conte quantas linhas de stg_scale_tickets têm loaded_at maior que o last_loaded_at de 'fact_delivery' em etl_watermark.",
      lesson: {
        title: 'Marca d’água',
        body: 'Uma marca d’água (watermark) guarda até onde a última carga foi: o maior horário de chegada, o maior id, a última data. A próxima carga lê só o que passou da marca e, no fim, avança a marca. É o jeito mais simples de carga incremental, e só funciona se a origem tiver uma coluna confiável que sempre cresce.',
        example: "SELECT *\nFROM stg_orders\nWHERE loaded_at > (SELECT last_loaded_at FROM etl_watermark WHERE table_name = 'fact_order');",
      },
      setup: AFTER_JULY_BATCH,
      tables: TABLES,
      solution: WHATS_NEW,
      check: {},
      hints: [
        "A marca sai de (SELECT last_loaded_at FROM etl_watermark WHERE table_name = 'fact_delivery').",
        'Compare loaded_at com ela num WHERE e conte.',
        `${WHATS_NEW};`,
      ],
      xp: 200,
      clue: {
        title: 'Cento e oitenta e cinco linhas',
        body: 'Desde a primeira carga chegaram 185 linhas da balança. Antes de carregar, vale saber o que elas são.',
      },
    },
    {
      id: 's5-new-or-fix',
      title: 'Nova ou corrigida',
      concepts: ['CASE com EXISTS'],
      briefing: [
        { from: 'valdir', text: 'Na semana passada a balança da filial de Rio Verde estava descalibrada. Repesamos alguns caminhões de junho.' },
        { from: 'bianca', text: 'Então nem toda linha nova é pesagem nova. Separa: o ticket já está no fato ou não?' },
      ],
      task: "Classifique as linhas novas (depois da marca d'água) em 'nova' (o ticket ainda não está em fact_delivery) e 'correção' (já está), e mostre quantas há de cada.",
      lesson: {
        title: 'Inserir ou atualizar',
        body: 'Numa carga incremental, uma linha nova da origem pode ser algo inédito (vai virar INSERT) ou uma nova versão de algo já carregado (vai virar UPDATE). EXISTS contra a tabela de destino separa os dois casos.',
        example:
          "SELECT CASE WHEN EXISTS (SELECT 1 FROM fact_order f WHERE f.order_id = s.order_id) THEN 'atualizar' ELSE 'inserir' END, COUNT(*)\nFROM stg_orders s\nGROUP BY 1;",
      },
      setup: AFTER_JULY_BATCH,
      tables: TABLES,
      solution: NEW_OR_FIX,
      check: {},
      hints: [
        "Um CASE WHEN EXISTS (SELECT 1 FROM fact_delivery f WHERE f.ticket_id = t.ticket_id) THEN 'correção' ELSE 'nova' END.",
        'Filtre pela marca d’água como na missão anterior e agrupe pelo CASE.',
        `${NEW_OR_FIX};`,
      ],
      xp: 200,
      clue: {
        title: 'Cento e sessenta mais vinte e cinco',
        body: '160 pesagens novas, de julho, e 25 correções de pesagens de junho que já estavam no data warehouse.',
      },
    },
    {
      id: 's5-what-changed',
      title: 'Antes e depois',
      concepts: ['Comparar versões'],
      briefing: [
        { from: 'sonia', text: 'Se o peso mudou, o valor que eu paguei em junho pode estar errado. Quero ver o antes e o depois de cada correção.' },
        { from: 'bianca', text: 'O antes está no fato; o depois, na staging.' },
      ],
      task: 'Para cada correção, mostre ticket_id, o net_kg que está em fact_delivery (antes) e o net_kg que chegou na staging (depois).',
      lesson: {
        title: 'Comparando versões',
        body: 'Antes de sobrescrever um dado, vale olhar a diferença. Um JOIN entre a versão nova (staging) e a carregada (fato) pela chave do grão mostra lado a lado o que vai mudar. É a mesma ideia de um diff.',
        example: 'SELECT s.order_id, f.total AS antes, s.total AS depois\nFROM stg_orders s\nJOIN fact_order f ON f.order_id = s.order_id\nWHERE s.total <> f.total;',
      },
      setup: AFTER_JULY_BATCH,
      tables: TABLES,
      solution: WHAT_CHANGED,
      check: {},
      hints: [
        'FROM stg_scale_tickets t JOIN fact_delivery f ON f.ticket_id = t.ticket_id.',
        'Filtre pela marca d’água e mostre t.ticket_id, f.net_kg e t.net_kg.',
        `${WHAT_CHANGED};`,
      ],
      xp: 200,
      clue: {
        title: 'Dezenove toneladas a menos',
        body: 'Todas as correções aumentaram a tara, e o peso líquido caiu em todas. Somadas, são 19 toneladas que o data warehouse tinha a mais, e que o financeiro pagou em junho.',
      },
    },
    {
      id: 's5-merge',
      title: 'MERGE',
      concepts: ['MERGE'],
      briefing: [
        {
          from: 'bianca',
          text: 'Inserir as novas e atualizar as corrigidas, num comando só. É para isso que existe o MERGE.',
        },
        { from: 'bianca', text: 'A origem do MERGE são só as linhas depois da marca, uma por ticket, já com as chaves do data warehouse.' },
      ],
      task: 'Use MERGE INTO fact_delivery com as linhas novas (depois da marca, uma por ticket, só com contrato existente, com contract_sk e date_sk): quando o ticket já existe, atualize contract_sk, date_sk, net_kg, moisture_pct e weighed_at; quando não existe, insira.',
      lesson: {
        title: 'MERGE',
        body: 'MERGE INTO destino USING origem ON condição WHEN MATCHED THEN UPDATE … WHEN NOT MATCHED THEN INSERT … faz o upsert inteiro de uma vez. A origem pode ser uma subquery, e não pode ter duas linhas para a mesma chave. O MERGE existe no Postgres (desde a versão 15) e no SQL Server com quase a mesma sintaxe.',
        example:
          'MERGE INTO fact_order f\nUSING (SELECT order_id, total FROM stg_orders) s\nON f.order_id = s.order_id\nWHEN MATCHED THEN UPDATE SET total = s.total\nWHEN NOT MATCHED THEN INSERT (order_id, total) VALUES (s.order_id, s.total);',
      },
      setup: AFTER_JULY_BATCH,
      tables: TABLES,
      solution: MERGE_DELIVERIES,
      verify: DELIVERIES_BY_KEY,
      check: {},
      hints: [
        "A origem: SELECT DISTINCT ON (t.ticket_id) t.ticket_id, c.contract_sk, to_char(t.weighed_at, 'YYYYMMDD')::integer AS date_sk, t.net_kg, t.moisture_pct, t.weighed_at FROM stg_scale_tickets t JOIN dim_contract c ON c.contract_number = t.contract_number WHERE (marca d'água) ORDER BY t.ticket_id, t.loaded_at DESC.",
        'MERGE INTO fact_delivery f USING ( … ) s ON f.ticket_id = s.ticket_id WHEN MATCHED THEN UPDATE SET … WHEN NOT MATCHED THEN INSERT (…) VALUES (…).',
        MERGE_DELIVERIES,
      ],
      xp: 250,
      clue: {
        title: 'Um comando, dois casos',
        body: 'O MERGE inseriu as 160 pesagens de julho e corrigiu as 25 de junho, sem tocar nas outras 3.743.',
      },
    },
    {
      id: 's5-advance',
      title: 'Andar com a marca',
      concepts: ['Transação na carga'],
      briefing: [
        {
          from: 'bianca',
          text: 'Se o MERGE roda e a marca não anda, amanhã a carga lê tudo de novo. Se a marca anda e o MERGE falha, amanhã a carga pula o lote. Os dois precisam acontecer juntos.',
        },
      ],
      task: "Numa transação, faça o MERGE da missão anterior e depois avance last_loaded_at de 'fact_delivery' em etl_watermark para o maior loaded_at da staging. Confirme no fim.",
      lesson: {
        title: 'Carga e marca, juntas',
        body: 'A marca d’água só pode avançar se a carga deu certo, e a carga só vale se a marca avançou. Colocar os dois numa transação garante que acontecem juntos ou não acontecem. Atenção à ordem: o MERGE lê a marca antiga, então ele vem antes do UPDATE da marca.',
        example: "BEGIN;\nMERGE INTO fact_order … ;\nUPDATE etl_watermark SET last_loaded_at = (SELECT MAX(loaded_at) FROM stg_orders) WHERE table_name = 'fact_order';\nCOMMIT;",
      },
      setup: AFTER_JULY_BATCH,
      tables: TABLES,
      solution: `BEGIN;\n${MERGE_DELIVERIES}\n${ADVANCE_WATERMARK}\nCOMMIT;`,
      verify: AFTER_INCREMENT,
      check: {},
      hints: [
        'BEGIN; o MERGE da missão anterior; o UPDATE da marca; COMMIT;',
        "UPDATE etl_watermark SET last_loaded_at = (SELECT MAX(loaded_at) FROM stg_scale_tickets) WHERE table_name = 'fact_delivery';",
        `BEGIN;\n${MERGE_DELIVERIES}\n${ADVANCE_WATERMARK}\nCOMMIT;`,
      ],
      xp: 250,
      clue: {
        title: 'Marca no lugar',
        body: 'A marca d’água agora aponta para o último lote, de 6 de julho. A próxima carga começa exatamente dali.',
      },
    },
    {
      id: 's5-incremental',
      title: 'A carga de toda noite',
      concepts: ['Carga incremental completa', 'Tudo junto'],
      boss: true,
      briefing: [
        {
          from: 'bianca',
          text: 'O script que vai para o agendador: entregas pela marca d’água, com MERGE, e pagamentos novos sem duplicar. Tudo numa transação.',
        },
        { from: 'bianca', text: 'Ele vai rodar duas vezes seguidas na correção, como no servidor de verdade. Sem ajuda.' },
      ],
      task: "Numa transação: carregue as entregas novas e corrigidas (depois da marca d'água, uma por ticket, com MERGE), avance a marca de 'fact_delivery' e carregue em fact_payment os pagamentos que ainda não estão lá. O script precisa poder rodar duas vezes seguidas sem erro e sem mudar o resultado.",
      lesson: {
        title: 'Incremental e idempotente',
        body: 'Uma carga incremental boa é também idempotente: na segunda execução, a marca já andou e não há linhas novas; o MERGE e o ON CONFLICT não duplicam nada. Esse é o teste que todo script de carga precisa passar antes de ir para produção.',
        example: 'BEGIN;\nMERGE … ;\nUPDATE etl_watermark … ;\nINSERT … ON CONFLICT DO NOTHING;\nCOMMIT;',
      },
      setup: AFTER_JULY_BATCH,
      tables: TABLES,
      solution: INCREMENTAL_SQL,
      verify: FULL_INCREMENT,
      idempotent: true,
      check: {},
      hints: [],
      xp: 500,
      clue: {
        title: 'No agendador',
        body: '3.928 entregas, 1.446 pagamentos, marca d’água atualizada, e o script pode rodar quantas vezes o servidor quiser.',
      },
    },
  ],
  epilogue: [
    { from: 'bianca', text: 'A carga incremental está no agendador. Toda madrugada, só o que mudou.' },
    { from: 'sonia', text: 'Agora me ajuda com outra coisa. Tem produtor que mudou de cidade, de nome, e o relatório antigo fica errado.' },
    { from: 'bianca', text: 'Isso é histórico. Amanhã a gente ensina o data warehouse a lembrar do passado.' },
  ],
}
