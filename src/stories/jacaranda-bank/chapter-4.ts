import type { Chapter } from '../../engine/types'

const FRAUD = "kind = 'pix_out' AND device_id IS NULL"
const RAFAEL = "(SELECT id FROM employees WHERE full_name = 'Rafael Toledo')"

export const CHAPTER_4: Chapter = {
  id: 'jacaranda-4',
  number: 4,
  title: 'A rede',
  synopsis:
    'Quinta, 3 de dezembro. Um sobrenome não é prova. A Natália quer saber se cada uma das 40 vítimas foi aberta no sistema pelo Rafael minutos antes do golpe. As perguntas agora dependem de outras perguntas.',
  missions: [
    {
      id: 'j4-same-phone',
      title: 'Quem mais usa aquele celular',
      concepts: ['Subquery escalar'],
      briefing: [
        {
          from: 'caio',
          text: 'Ontem vimos que os seis laranjas usam o mesmo Android. Hoje quero saber se mais alguém no banco usa esse aparelho, sem copiar a impressão digital na mão.',
        },
        { from: 'helena', text: 'Parte da conta 487. O resto o banco te diz.' },
      ],
      task: 'Liste customer_id, platform e first_seen_at de todos os aparelhos com a mesma impressão digital do aparelho do dono da conta 487.',
      lesson: {
        title: 'Subquery escalar',
        body: 'Uma consulta entre parênteses pode virar um valor dentro de outra. Se ela devolve uma linha e uma coluna, dá para usá-la onde você usaria um número ou um texto: WHERE coluna = (SELECT …). Subqueries podem ser aninhadas.',
        example: "SELECT full_name\nFROM customers\nWHERE id = (SELECT customer_id FROM accounts WHERE number = '12345-6');",
      },
      solution:
        'SELECT customer_id, platform, first_seen_at FROM devices WHERE fingerprint = (SELECT fingerprint FROM devices WHERE customer_id = (SELECT customer_id FROM accounts WHERE id = 487))',
      check: {},
      hints: [
        'O dono da conta 487 sai de (SELECT customer_id FROM accounts WHERE id = 487).',
        'A impressão digital dele sai de (SELECT fingerprint FROM devices WHERE customer_id = …). Use essa subquery no WHERE fingerprint = ….',
        'SELECT customer_id, platform, first_seen_at FROM devices WHERE fingerprint = (SELECT fingerprint FROM devices WHERE customer_id = (SELECT customer_id FROM accounts WHERE id = 487));',
      ],
      xp: 125,
      clue: {
        title: 'Rede fechada',
        body: 'Só os seis laranjas, cada um cadastrado num dia, de 1º a 6 de novembro. Ninguém mais no banco usa aquele aparelho: a rede é pequena e foi montada para isso.',
      },
    },
    {
      id: 'j4-rafael-nights',
      title: 'O que o Rafael abriu',
      concepts: ['Subquery no WHERE', 'DISTINCT'],
      briefing: [
        { from: 'natalia', text: 'Quero a lista das contas que o Rafael consultou de madrugada. Só as contas, sem repetir.' },
        { from: 'caio', text: "Não precisa decorar o id dele: deixa o banco achar pelo nome." },
      ],
      task: 'Liste, sem repetição, as contas (account_id) que o funcionário Rafael Toledo consultou entre meia-noite e 5h59, achando o id dele com uma subquery pelo nome.',
      lesson: {
        title: 'Deixe o banco achar o id',
        body: 'Ids mudam de um ambiente para outro; nomes e códigos de negócio, não. Uma subquery escalar no WHERE busca o id na hora, e a consulta continua certa mesmo que o id seja outro.',
        example: "SELECT COUNT(*)\nFROM access_logs\nWHERE employee_id = (SELECT id FROM employees WHERE full_name = 'Helena Prado');",
      },
      solution: `SELECT DISTINCT account_id FROM access_logs WHERE employee_id = ${RAFAEL} AND EXTRACT(HOUR FROM accessed_at) < 6`,
      check: {},
      hints: [
        `O id dele: ${RAFAEL}.`,
        'Filtre o horário com EXTRACT(HOUR FROM accessed_at) < 6 e use SELECT DISTINCT account_id.',
        `SELECT DISTINCT account_id FROM access_logs WHERE employee_id = ${RAFAEL} AND EXTRACT(HOUR FROM accessed_at) < 6;`,
      ],
      xp: 125,
      clue: {
        title: 'Quarenta contas',
        body: 'Os 59 acessos de madrugada do Rafael passam por 40 contas diferentes. O mesmo número de vítimas.',
      },
    },
    {
      id: 'j4-same-forty',
      title: 'As mesmas quarenta?',
      concepts: ['IN (subquery)'],
      briefing: [
        { from: 'helena', text: 'Quarenta e quarenta. Pode ser coincidência de número. Quero ver se são as mesmas contas.' },
        { from: 'caio', text: 'IN aceita uma lista escrita à mão, mas também aceita uma consulta inteira.' },
      ],
      task: 'Liste id, account_id e amount dos PIX sem aparelho cuja conta de origem está entre as contas que o Rafael consultou de madrugada.',
      lesson: {
        title: 'IN com subquery',
        body: 'WHERE coluna IN (SELECT …) mantém as linhas cujo valor aparece no resultado da subquery. A subquery precisa devolver uma coluna só; ela pode ter quantas linhas quiser.',
        example: "SELECT full_name\nFROM customers\nWHERE id IN (SELECT customer_id FROM accounts WHERE status = 'blocked');",
      },
      solution: `SELECT id, account_id, amount FROM transactions WHERE ${FRAUD} AND account_id IN (SELECT account_id FROM access_logs WHERE employee_id = ${RAFAEL} AND EXTRACT(HOUR FROM accessed_at) < 6)`,
      check: {},
      hints: [
        'A subquery é a consulta da missão anterior, sem o DISTINCT (o IN não se importa com repetição).',
        `WHERE ${FRAUD} AND account_id IN (SELECT account_id FROM access_logs WHERE …).`,
        `SELECT id, account_id, amount FROM transactions WHERE ${FRAUD} AND account_id IN (SELECT account_id FROM access_logs WHERE employee_id = ${RAFAEL} AND EXTRACT(HOUR FROM accessed_at) < 6);`,
      ],
      xp: 125,
      clue: {
        title: 'Quarenta de quarenta',
        body: 'Todos os 40 PIX saíram de contas que o Rafael abriu de madrugada. Nenhuma vítima ficou de fora. Falta saber se ele abriu antes ou depois do golpe.',
      },
    },
    {
      id: 'j4-before',
      title: 'Antes ou depois?',
      concepts: ['EXISTS', 'Subquery correlacionada', 'INTERVAL'],
      briefing: [
        {
          from: 'natalia',
          text: 'Se ele abriu a conta depois, pode dizer que estava investigando uma reclamação. Se abriu antes, não tem explicação.',
        },
        {
          from: 'caio',
          text: 'Para cada PIX, pergunte: existe um acesso do Rafael a essa mesma conta na hora anterior? Essa pergunta muda a cada linha. É uma subquery correlacionada.',
        },
      ],
      task: 'Liste id, account_id e created_at dos PIX sem aparelho para os quais existe um acesso do Rafael à mesma conta na hora anterior ao PIX.',
      lesson: {
        title: 'EXISTS e subquery correlacionada',
        body: 'EXISTS (SELECT 1 FROM … WHERE …) é verdadeiro se a subquery devolve ao menos uma linha. Quando a subquery usa colunas da consulta de fora (t.account_id), ela é reavaliada a cada linha. NOT EXISTS faz o contrário. Datas aceitam aritmética: t.created_at - INTERVAL \'1 hour\'.',
        example:
          "SELECT c.full_name\nFROM customers c\nWHERE NOT EXISTS (\n  SELECT 1 FROM devices d\n  WHERE d.customer_id = c.id AND d.platform = 'ios'\n);",
      },
      solution: `SELECT t.id, t.account_id, t.created_at FROM transactions t WHERE t.kind = 'pix_out' AND t.device_id IS NULL AND EXISTS (SELECT 1 FROM access_logs l WHERE l.employee_id = ${RAFAEL} AND l.account_id = t.account_id AND l.accessed_at BETWEEN t.created_at - INTERVAL '1 hour' AND t.created_at)`,
      check: {},
      hints: [
        'Dê apelidos: transactions t por fora, access_logs l dentro do EXISTS.',
        "Dentro do EXISTS, ligue as duas com l.account_id = t.account_id e limite o tempo com l.accessed_at BETWEEN t.created_at - INTERVAL '1 hour' AND t.created_at.",
        `SELECT t.id, t.account_id, t.created_at FROM transactions t WHERE t.kind = 'pix_out' AND t.device_id IS NULL AND EXISTS (SELECT 1 FROM access_logs l WHERE l.employee_id = ${RAFAEL} AND l.account_id = t.account_id AND l.accessed_at BETWEEN t.created_at - INTERVAL '1 hour' AND t.created_at);`,
      ],
      xp: 150,
      clue: {
        title: 'Sempre antes',
        body: 'Em todos os 40 golpes, o Rafael abriu a conta da vítima na hora anterior ao PIX. Nenhuma reclamação para investigar ainda: ele olhava a conta e, minutos depois, o dinheiro saía.',
      },
    },
    {
      id: 'j4-minutes',
      title: 'Quantos minutos',
      concepts: ['WITH (CTE)', 'Subtração de datas'],
      briefing: [
        { from: 'caio', text: 'Quero medir o intervalo entre ele abrir a conta e o PIX sair. A consulta fica grande; vou te mostrar como quebrar em partes com nome.' },
        { from: 'helena', text: 'Um intervalo curto e constante é rotina. E rotina é premeditação.' },
      ],
      task: "Usando WITH, monte uma parte com os PIX sem aparelho e outra com as consultas do tipo view_account do Rafael. Junte as duas pela conta, com o acesso na hora anterior ao PIX, e mostre o menor e o maior intervalo (created_at do PIX menos accessed_at).",
      lesson: {
        title: 'CTEs com WITH',
        body: 'WITH nome AS (SELECT …) cria uma tabela temporária que só existe durante a consulta. Dá para declarar várias, separadas por vírgula, e usar umas nas outras. Subtrair dois timestamps devolve um intervalo, como 00:12:30.',
        example:
          "WITH novos AS (\n  SELECT id, full_name FROM customers WHERE created_at >= '2026-01-01'\n)\nSELECT n.full_name, a.balance\nFROM novos n\nJOIN accounts a ON a.customer_id = n.id;",
      },
      solution: `WITH fraud AS (SELECT id, account_id, created_at FROM transactions WHERE ${FRAUD}), views AS (SELECT account_id, accessed_at FROM access_logs WHERE employee_id = ${RAFAEL} AND action = 'view_account') SELECT MIN(f.created_at - v.accessed_at), MAX(f.created_at - v.accessed_at) FROM fraud f JOIN views v ON v.account_id = f.account_id AND v.accessed_at BETWEEN f.created_at - INTERVAL '1 hour' AND f.created_at`,
      check: {},
      hints: [
        `Primeira parte: fraud AS (SELECT id, account_id, created_at FROM transactions WHERE ${FRAUD}). Segunda: views AS (SELECT account_id, accessed_at FROM access_logs WHERE … AND action = 'view_account').`,
        "Junte com FROM fraud f JOIN views v ON v.account_id = f.account_id AND v.accessed_at BETWEEN f.created_at - INTERVAL '1 hour' AND f.created_at.",
        `WITH fraud AS (SELECT id, account_id, created_at FROM transactions WHERE ${FRAUD}), views AS (SELECT account_id, accessed_at FROM access_logs WHERE employee_id = ${RAFAEL} AND action = 'view_account') SELECT MIN(f.created_at - v.accessed_at), MAX(f.created_at - v.accessed_at) FROM fraud f JOIN views v ON v.account_id = f.account_id AND v.accessed_at BETWEEN f.created_at - INTERVAL '1 hour' AND f.created_at;`,
      ],
      xp: 150,
      clue: {
        title: 'Entre 10 e 40 minutos',
        body: 'O intervalo vai de 9min48s a 39min14s. Tempo de abrir a conta, conferir o saldo, olhar o extrato e lançar a transferência pelo sistema interno.',
      },
    },
    {
      id: 'j4-where-money',
      title: 'Onde está o dinheiro',
      concepts: ['Várias CTEs', 'Subquery no SELECT'],
      briefing: [
        { from: 'natalia', text: 'O jurídico perguntou a única coisa que importa para as vítimas: dá para recuperar alguma coisa?' },
        { from: 'caio', text: 'Uma linha com quatro números: quanto saiu das vítimas, quanto chegou na 414, quanto foi sacado de lá e quanto ainda está na conta.' },
      ],
      task: 'Em uma linha, mostre: o total dos PIX sem aparelho, o total de PIX recebidos pela conta 414, o total sacado da conta 414 (kind = \'withdrawal\') e o saldo atual da conta 414.',
      lesson: {
        title: 'Juntando números de lugares diferentes',
        body: 'Cada número pode vir de uma CTE ou de uma subquery escalar no próprio SELECT. CTEs de uma linha só podem ser combinadas com FROM a, b, c, o que junta todas as linhas de cada uma.',
        example:
          "WITH clientes AS (SELECT COUNT(*) AS n FROM customers),\n     contas AS (SELECT COUNT(*) AS n FROM accounts)\nSELECT c.n, a.n, (SELECT COUNT(*) FROM devices)\nFROM clientes c, contas a;",
      },
      solution: `WITH stolen AS (SELECT SUM(amount) AS total FROM transactions WHERE ${FRAUD}), arrived AS (SELECT SUM(amount) AS total FROM transactions WHERE kind = 'pix_out' AND counterparty_account_id = 414), withdrawn AS (SELECT SUM(amount) AS total FROM transactions WHERE account_id = 414 AND kind = 'withdrawal') SELECT s.total, a.total, w.total, (SELECT balance FROM accounts WHERE id = 414) FROM stolen s, arrived a, withdrawn w`,
      check: {},
      hints: [
        "Três CTEs de uma linha: o total roubado, o total recebido pela 414 (counterparty_account_id = 414) e o total sacado (account_id = 414 AND kind = 'withdrawal').",
        'O saldo pode vir de uma subquery no SELECT: (SELECT balance FROM accounts WHERE id = 414). Combine as CTEs com FROM stolen s, arrived a, withdrawn w.',
        `WITH stolen AS (SELECT SUM(amount) AS total FROM transactions WHERE ${FRAUD}), arrived AS (SELECT SUM(amount) AS total FROM transactions WHERE kind = 'pix_out' AND counterparty_account_id = 414), withdrawn AS (SELECT SUM(amount) AS total FROM transactions WHERE account_id = 414 AND kind = 'withdrawal') SELECT s.total, a.total, w.total, (SELECT balance FROM accounts WHERE id = 414) FROM stolen s, arrived a, withdrawn w;`,
      ],
      xp: 150,
      clue: {
        title: 'R$ 140 mil parados',
        body: 'Saíram R$ 196.224,15 das vítimas; R$ 180.820,52 chegaram à Renata, e o resto ficou com os laranjas. Ela sacou R$ 42.588,71 em espécie. Os outros R$ 140.554,93 ainda estão na conta 414. Dá para bloquear.',
      },
    },
    {
      id: 'j4-no-alibi',
      title: 'Sem álibi',
      concepts: ['NOT EXISTS', 'Tudo junto'],
      boss: true,
      briefing: [
        {
          from: 'natalia',
          text: 'A defesa vai dizer que ele abria contas de madrugada o tempo todo, a trabalho, e que os golpes coincidiram com alguns desses acessos.',
        },
        {
          from: 'helena',
          text: 'Então prova o contrário. Quantos acessos de madrugada ele fez, e quantos deles não foram seguidos de um golpe na mesma conta em até uma hora?',
        },
        { from: 'caio', text: 'Sem ajuda dessa vez.' },
      ],
      task: 'Em uma linha, mostre o total de acessos do Rafael entre meia-noite e 5h59 e quantos desses acessos não foram seguidos, em até uma hora, de um PIX sem aparelho saindo da mesma conta.',
      lesson: {
        title: 'Provando uma ausência',
        body: 'NOT EXISTS responde "para quais linhas não existe nada que…". Combinado com uma CTE para o recorte e com subqueries escalares no SELECT, dá para comparar o total com a exceção numa linha só.',
        example:
          "WITH noite AS (SELECT * FROM transactions WHERE EXTRACT(HOUR FROM created_at) < 6)\nSELECT (SELECT COUNT(*) FROM noite),\n       (SELECT COUNT(*) FROM noite n WHERE n.description IS NULL);",
      },
      solution: `WITH night AS (SELECT account_id, accessed_at FROM access_logs WHERE employee_id = ${RAFAEL} AND EXTRACT(HOUR FROM accessed_at) < 6) SELECT (SELECT COUNT(*) FROM night), (SELECT COUNT(*) FROM night n WHERE NOT EXISTS (SELECT 1 FROM transactions t WHERE t.account_id = n.account_id AND t.kind = 'pix_out' AND t.device_id IS NULL AND t.created_at BETWEEN n.accessed_at AND n.accessed_at + INTERVAL '1 hour'))`,
      check: {},
      hints: [],
      xp: 350,
      clue: {
        title: 'Cinquenta e nove a zero',
        body: 'O Rafael fez 59 acessos de madrugada em novembro. Nenhum deixou de ser seguido por um golpe na mesma conta em menos de uma hora. Não existe acesso noturno inocente.',
      },
    },
  ],
  epilogue: [
    { from: 'helena', text: 'Quarenta de quarenta, sempre antes, e nenhum acesso de madrugada sem golpe depois. Não é mais coincidência.' },
    { from: 'natalia', text: 'O jurídico já pediu o bloqueio da 414. Os R$ 140 mil não saem de lá.' },
    {
      from: 'caio',
      text: 'A polícia vai querer a linha do tempo completa, noite por noite, acesso por acesso. Amanhã eu te ensino window functions.',
    },
  ],
}
