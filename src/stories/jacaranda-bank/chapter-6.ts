import type { Chapter } from '../../engine/types'

const FRAUD = "kind = 'pix_out' AND device_id IS NULL"
const NEXT_HOP =
  "t.account_id = h.counterparty_account_id AND t.kind = 'pix_out' AND t.created_at > h.created_at AND t.amount IN (ROUND(h.amount * 0.95, 2), ROUND(h.amount * 0.97, 2))"

export const CHAPTER_6: Chapter = {
  id: 'jacaranda-6',
  number: 6,
  title: 'O insider',
  synopsis:
    'Segunda, 7 de dezembro. O Rafael foi afastado, mas ninguém monta seis contas em seis cidades sozinho. Hoje você segue cada real até o fim da cadeia, salto por salto, com consultas que chamam a si mesmas.',
  missions: [
    {
      id: 'j6-calendar',
      title: 'As noites de folga',
      concepts: ['WITH RECURSIVE', 'Gerando linhas'],
      briefing: [
        { from: 'helena', text: 'Em novembro, quais noites passaram sem golpe? Quero o calendário completo, não só os dias que aparecem na tabela.' },
        {
          from: 'caio',
          text: 'Dia sem golpe não tem linha em transactions. Então a gente gera os dias: uma CTE recursiva começa em 1º de novembro e soma um dia até o 29.',
        },
      ],
      task: 'Gere todos os dias de 1º a 29 de novembro de 2026 com uma CTE recursiva e liste os dias em que não houve nenhum PIX sem aparelho.',
      lesson: {
        title: 'WITH RECURSIVE',
        body: 'Uma CTE recursiva tem duas partes unidas por UNION ALL: a âncora (as linhas iniciais) e o passo recursivo, que lê a própria CTE para produzir as próximas linhas. A repetição para quando o passo não devolve mais nada, por isso o WHERE de parada é obrigatório.',
        example: 'WITH RECURSIVE n AS (\n  SELECT 1 AS i\n  UNION ALL\n  SELECT i + 1 FROM n WHERE i < 10\n)\nSELECT i FROM n;',
      },
      solution: `WITH RECURSIVE days AS (SELECT DATE '2026-11-01' AS d UNION ALL SELECT d + 1 FROM days WHERE d < DATE '2026-11-29') SELECT days.d FROM days LEFT JOIN transactions t ON t.created_at::date = days.d AND t.${FRAUD.replace(' AND ', ' AND t.')} WHERE t.id IS NULL`,
      check: {},
      hints: [
        "A âncora é SELECT DATE '2026-11-01' AS d. O passo é SELECT d + 1 FROM days WHERE d < DATE '2026-11-29'.",
        "Depois, um LEFT JOIN com transactions pela data (t.created_at::date = days.d), com o filtro de fraude no ON, e WHERE t.id IS NULL, como no capítulo 3.",
        `WITH RECURSIVE days AS (SELECT DATE '2026-11-01' AS d UNION ALL SELECT d + 1 FROM days WHERE d < DATE '2026-11-29') SELECT days.d FROM days LEFT JOIN transactions t ON t.created_at::date = days.d AND t.${FRAUD.replace(' AND ', ' AND t.')} WHERE t.id IS NULL;`,
      ],
      xp: 175,
      clue: {
        title: 'Quatro noites',
        body: 'Só quatro noites sem golpe: 1º e 2 de novembro, antes de tudo começar, e os dias 4 e 10. Em nenhuma delas o Rafael acessou conta de cliente de madrugada.',
      },
    },
    {
      id: 'j6-one-victim',
      title: 'Seguindo um real',
      concepts: ['Recursão sobre dados', 'Profundidade'],
      briefing: [
        {
          from: 'caio',
          text: 'Descobri a regra dos repasses: o laranja manda 95% do que recebeu, a intermediária manda 97%. Então o próximo salto é um PIX saindo da conta que recebeu, depois do anterior, com valor ROUND(anterior × 0,95, 2) ou ROUND(anterior × 0,97, 2).',
        },
        { from: 'helena', text: 'Começa pela maior perda, os R$ 4.999,21. Quero ver cada salto até onde o dinheiro parou.' },
      ],
      task: 'Partindo do PIX sem aparelho de maior valor, siga os repasses com uma CTE recursiva e mostre, para cada salto, a profundidade (0 no golpe), a conta de origem, a de destino, o valor e o horário.',
      lesson: {
        title: 'Recursão sobre uma cadeia',
        body: 'A âncora pode ser uma linha de verdade da tabela, e o passo recursivo faz um JOIN entre a CTE (o salto atual, h) e a tabela (o próximo salto, t). Uma coluna de profundidade, que começa em 0 e soma 1 a cada passo, diz em que salto cada linha está.',
        example:
          'WITH RECURSIVE chain AS (\n  SELECT id, 0 AS depth FROM accounts WHERE id = 1\n  UNION ALL\n  SELECT a.id, c.depth + 1\n  FROM chain c JOIN accounts a ON a.id = c.id + 1\n  WHERE c.depth < 3\n)\nSELECT * FROM chain;',
      },
      solution: `WITH RECURSIVE hops AS (SELECT account_id, counterparty_account_id, amount, created_at, 0 AS depth FROM transactions WHERE ${FRAUD} AND amount = (SELECT MAX(amount) FROM transactions WHERE ${FRAUD}) UNION ALL SELECT t.account_id, t.counterparty_account_id, t.amount, t.created_at, h.depth + 1 FROM hops h JOIN transactions t ON ${NEXT_HOP}) SELECT depth, account_id, counterparty_account_id, amount, created_at FROM hops`,
      check: {},
      hints: [
        `Âncora: o PIX sem aparelho com amount = (SELECT MAX(amount) FROM transactions WHERE ${FRAUD}), com 0 AS depth.`,
        `Passo: FROM hops h JOIN transactions t ON ${NEXT_HOP}, com h.depth + 1.`,
        `WITH RECURSIVE hops AS (SELECT account_id, counterparty_account_id, amount, created_at, 0 AS depth FROM transactions WHERE ${FRAUD} AND amount = (SELECT MAX(amount) FROM transactions WHERE ${FRAUD}) UNION ALL SELECT t.account_id, t.counterparty_account_id, t.amount, t.created_at, h.depth + 1 FROM hops h JOIN transactions t ON ${NEXT_HOP}) SELECT depth, account_id, counterparty_account_id, amount, created_at FROM hops;`,
      ],
      xp: 200,
      clue: {
        title: 'Três saltos',
        body: 'Os R$ 4.999,21 viraram R$ 4.749,25 na conta-laranja e R$ 4.606,77 na intermediária, e terminaram na conta 414 da Renata. Do golpe à chegada, menos de cinco horas.',
      },
    },
    {
      id: 'j6-all-chains',
      title: 'Todas as cadeias',
      concepts: ['Recursão com várias âncoras'],
      briefing: [
        { from: 'natalia', text: 'Um caso é exemplo. O promotor vai querer os quarenta.' },
        {
          from: 'caio',
          text: 'Troca a âncora por todos os golpes e carrega o horário do golpe original em cada salto. No fim, olha só os saltos que chegam na 414.',
        },
      ],
      task: 'Siga as cadeias dos 40 golpes de uma vez, levando o horário do golpe original em cada salto. Em uma linha, mostre quantos saltos chegaram à conta 414, o menor e o maior tempo entre o golpe e a chegada.',
      lesson: {
        title: 'Carregando valores pela recursão',
        body: 'Colunas da âncora podem ser repetidas em cada passo (h.started_at) para que o último salto ainda saiba de onde veio. Com várias linhas na âncora, a recursão segue todas as cadeias em paralelo.',
        example:
          'WITH RECURSIVE r AS (\n  SELECT id, id AS root FROM accounts WHERE id <= 3\n  UNION ALL\n  SELECT r.id + 10, r.root FROM r WHERE r.id < 20\n)\nSELECT root, COUNT(*) FROM r GROUP BY root;',
      },
      solution: `WITH RECURSIVE hops AS (SELECT account_id, counterparty_account_id, amount, created_at, created_at AS started_at FROM transactions WHERE ${FRAUD} UNION ALL SELECT t.account_id, t.counterparty_account_id, t.amount, t.created_at, h.started_at FROM hops h JOIN transactions t ON ${NEXT_HOP}) SELECT COUNT(*), MIN(created_at - started_at), MAX(created_at - started_at) FROM hops WHERE counterparty_account_id = 414`,
      check: {},
      hints: [
        `A âncora agora é todo PIX sem aparelho, com created_at AS started_at.`,
        'No passo, repita h.started_at. Por fora, filtre WHERE counterparty_account_id = 414 e agregue created_at - started_at.',
        `WITH RECURSIVE hops AS (SELECT account_id, counterparty_account_id, amount, created_at, created_at AS started_at FROM transactions WHERE ${FRAUD} UNION ALL SELECT t.account_id, t.counterparty_account_id, t.amount, t.created_at, h.started_at FROM hops h JOIN transactions t ON ${NEXT_HOP}) SELECT COUNT(*), MIN(created_at - started_at), MAX(created_at - started_at) FROM hops WHERE counterparty_account_id = 414;`,
      ],
      xp: 200,
      clue: {
        title: 'Quarenta de quarenta, de novo',
        body: 'As 40 cadeias terminam na Renata, entre 1h50 e 6h30 depois do golpe. Antes de o cliente acordar, o dinheiro já tinha passado por três contas.',
      },
    },
    {
      id: 'j6-tree',
      title: 'A árvore',
      concepts: ['Recursão de trás para frente', 'UNION', 'Limite de profundidade'],
      briefing: [
        { from: 'helena', text: 'Agora ao contrário: parte da conta da Renata e sobe. Quem manda para ela, quem manda para quem manda…' },
        {
          from: 'caio',
          text: 'Cuidado: subindo demais você entra nas contas honestas, que trocam PIX entre si, e a recursão não termina. Limite a profundidade e use UNION para não repetir conta.',
        },
      ],
      task: 'Partindo da conta 414 (profundidade 0), suba pelos PIX recebidos até a profundidade 3. Mostre cada profundidade e quantas contas diferentes existem nela.',
      lesson: {
        title: 'UNION e parada segura',
        body: 'UNION ALL mantém linhas repetidas; UNION descarta as já vistas, o que impede a recursão de rodar em círculos quando os dados têm ciclos. Em grafos de verdade, sempre limite a profundidade no WHERE do passo recursivo.',
        example:
          'WITH RECURSIVE up AS (\n  SELECT 1 AS id, 0 AS depth\n  UNION\n  SELECT up.id + 1, up.depth + 1 FROM up WHERE up.depth < 5\n)\nSELECT * FROM up;',
      },
      solution:
        "WITH RECURSIVE tree AS (SELECT 414 AS account_id, 0 AS depth UNION SELECT t.account_id, tree.depth + 1 FROM tree JOIN transactions t ON t.counterparty_account_id = tree.account_id AND t.kind = 'pix_out' WHERE tree.depth < 3) SELECT depth, COUNT(DISTINCT account_id) FROM tree GROUP BY depth",
      check: {},
      hints: [
        'Âncora: SELECT 414 AS account_id, 0 AS depth.',
        "Passo: JOIN transactions t ON t.counterparty_account_id = tree.account_id AND t.kind = 'pix_out', devolvendo t.account_id, com WHERE tree.depth < 3. Una as partes com UNION.",
        "WITH RECURSIVE tree AS (SELECT 414 AS account_id, 0 AS depth UNION SELECT t.account_id, tree.depth + 1 FROM tree JOIN transactions t ON t.counterparty_account_id = tree.account_id AND t.kind = 'pix_out' WHERE tree.depth < 3) SELECT depth, COUNT(DISTINCT account_id) FROM tree GROUP BY depth;",
      ],
      xp: 200,
      clue: {
        title: 'Uma conta, duas, seis, quarenta',
        body: 'No topo, a Renata. Abaixo, as 2 intermediárias; abaixo delas, os 6 laranjas; e na base, as 40 vítimas. A rede inteira cabe numa árvore de quatro níveis.',
      },
    },
    {
      id: 'j6-limits',
      title: 'Quem preparou as contas',
      concepts: ['Recursão + JOIN'],
      briefing: [
        {
          from: 'natalia',
          text: 'Conta nova tem limite de PIX baixo. Para receber cinco mil de madrugada, alguém precisou aumentar o limite dessas contas.',
        },
        { from: 'caio', text: "Isso fica em access_logs, com action = 'update_limit'. Use a árvore, sem as vítimas, e veja quem mexeu." },
      ],
      task: "Monte a árvore a partir da conta 414 até a profundidade 2 (Renata, intermediárias e laranjas). Junte com access_logs (action = 'update_limit') e employees, e mostre o nome de quem alterou limites nessas contas e em quantas contas diferentes.",
      lesson: {
        title: 'A recursão é só o começo',
        body: 'O resultado de uma CTE recursiva é uma tabela como outra qualquer: dá para fazer JOIN, filtrar e agrupar por cima dela.',
        example:
          'WITH RECURSIVE n AS (SELECT 1 AS id UNION ALL SELECT id + 1 FROM n WHERE id < 5)\nSELECT n.id, e.full_name\nFROM n JOIN employees e ON e.id = n.id;',
      },
      solution:
        "WITH RECURSIVE tree AS (SELECT 414 AS account_id, 0 AS depth UNION SELECT t.account_id, tree.depth + 1 FROM tree JOIN transactions t ON t.counterparty_account_id = tree.account_id AND t.kind = 'pix_out' WHERE tree.depth < 2) SELECT e.full_name, COUNT(DISTINCT l.account_id) FROM tree JOIN access_logs l ON l.account_id = tree.account_id AND l.action = 'update_limit' JOIN employees e ON e.id = l.employee_id GROUP BY e.full_name",
      check: {},
      hints: [
        'É a árvore da missão anterior com WHERE tree.depth < 2.',
        "Por fora: JOIN access_logs l ON l.account_id = tree.account_id AND l.action = 'update_limit' JOIN employees e ON e.id = l.employee_id, agrupando por e.full_name.",
        "WITH RECURSIVE tree AS (SELECT 414 AS account_id, 0 AS depth UNION SELECT t.account_id, tree.depth + 1 FROM tree JOIN transactions t ON t.counterparty_account_id = tree.account_id AND t.kind = 'pix_out' WHERE tree.depth < 2) SELECT e.full_name, COUNT(DISTINCT l.account_id) FROM tree JOIN access_logs l ON l.account_id = tree.account_id AND l.action = 'update_limit' JOIN employees e ON e.id = l.employee_id GROUP BY e.full_name;",
      ],
      xp: 200,
      clue: {
        title: 'Ele preparou o caminho',
        body: 'Uma pessoa só alterou limites na rede: Rafael Toledo, em 8 contas (as 6 laranjas e as 2 intermediárias), sempre poucos minutos depois de cada abertura. Ele não só lançava os PIX: ele preparou as contas para recebê-los.',
      },
    },
    {
      id: 'j6-reached',
      title: 'O que chegou à Renata',
      concepts: ['Recursão + JOIN + filtro final', 'Tudo junto'],
      boss: true,
      briefing: [
        {
          from: 'natalia',
          text: 'Para o ressarcimento, o jurídico precisa de uma linha por vítima: quanto ela perdeu e quanto desse dinheiro chegou à conta da Renata.',
        },
        { from: 'helena', text: 'É a última peça do processo. Sem ajuda.' },
      ],
      task: 'Para cada um dos 40 golpes, mostre o nome da vítima, o valor roubado e o valor que, depois dos repasses, chegou à conta 414.',
      lesson: {
        title: 'Guardando a raiz',
        body: 'Para ligar o fim de cada cadeia ao começo, carregue pela recursão o que você vai precisar no final: o id do golpe, a conta da vítima e o valor original. No último salto, junte com as tabelas de cadastro.',
        example:
          'WITH RECURSIVE r AS (\n  SELECT id AS root, id, 0 AS depth FROM accounts WHERE id <= 3\n  UNION ALL\n  SELECT r.root, r.id + 10, r.depth + 1 FROM r WHERE r.depth < 2\n)\nSELECT root, id FROM r WHERE depth = 2;',
      },
      solution: `WITH RECURSIVE hops AS (SELECT account_id AS victim_account, amount AS stolen, counterparty_account_id, amount, created_at FROM transactions WHERE ${FRAUD} UNION ALL SELECT h.victim_account, h.stolen, t.counterparty_account_id, t.amount, t.created_at FROM hops h JOIN transactions t ON ${NEXT_HOP}) SELECT c.full_name, h.stolen, h.amount FROM hops h JOIN accounts a ON a.id = h.victim_account JOIN customers c ON c.id = a.customer_id WHERE h.counterparty_account_id = 414`,
      check: {},
      hints: [],
      xp: 450,
      clue: {
        title: 'Cada real rastreado',
        body: 'Quarenta vítimas, quarenta linhas. Do total roubado, R$ 180.820,52 chegaram à Renata, e cada centavo tem origem conhecida. O processo está completo.',
      },
    },
  ],
  epilogue: [
    {
      from: 'natalia',
      text: 'Rafael Toledo e Renata Toledo Brandão, irmã dele, foram indiciados hoje. Os seis laranjas eram cadastros com documentos comprados.',
    },
    { from: 'helena', text: 'Você chegou numa segunda-feira sem saber o nome de ninguém. Fechou o caso em uma semana.' },
    {
      from: 'caio',
      text: 'Falta uma coisa: devolver o que dá para devolver. Bloquear contas, estornar valores, tudo dentro de uma transação. Mexer em produção é outro jogo.',
    },
  ],
}
