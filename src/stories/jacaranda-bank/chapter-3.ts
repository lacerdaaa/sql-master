import type { Chapter } from '../../engine/types'

const FRAUD = "t.kind = 'pix_out' AND t.device_id IS NULL"
const MULES = '487, 488, 489, 490, 491, 492'

export const CHAPTER_3: Chapter = {
  id: 'jacaranda-3',
  number: 3,
  title: 'Siga o dinheiro',
  synopsis:
    'Quarta, 2 de dezembro. Você sabe por onde o dinheiro passou, mas ainda não sabe quem está do outro lado. Contas têm donos, donos têm cadastro, aparelho e histórico. Hora de cruzar tabelas.',
  missions: [
    {
      id: 'j3-owners',
      title: 'Nome aos bois',
      concepts: ['INNER JOIN', 'Apelidos de tabela'],
      briefing: [
        { from: 'caio', text: 'accounts tem customer_id. customers tem o nome. JOIN junta as duas usando essa ligação.' },
        { from: 'helena', text: `Começa pelos laranjas: ${MULES}. Quero nome e data de cadastro.` },
      ],
      task: `Para as contas ${MULES}, mostre o id da conta, o nome do dono (full_name) e quando ele virou cliente (customers.created_at).`,
      lesson: {
        title: 'INNER JOIN',
        body: 'FROM a JOIN b ON condição junta cada linha de a com as linhas de b que satisfazem a condição. Apelidos curtos (accounts a, customers c) evitam repetir o nome inteiro, e a.id deixa claro de qual tabela vem cada coluna.',
        example: 'SELECT d.id, c.full_name\nFROM devices d\nJOIN customers c ON c.id = d.customer_id\nLIMIT 5;',
      },
      solution: `SELECT a.id, c.full_name, c.created_at FROM accounts a JOIN customers c ON c.id = a.customer_id WHERE a.id IN (${MULES})`,
      check: {},
      hints: [
        'A ligação é a.customer_id = c.id.',
        `Comece com FROM accounts a JOIN customers c ON c.id = a.customer_id e filtre com WHERE a.id IN (${MULES}).`,
        `SELECT a.id, c.full_name, c.created_at FROM accounts a JOIN customers c ON c.id = a.customer_id WHERE a.id IN (${MULES});`,
      ],
      xp: 100,
      clue: {
        title: 'Um por dia',
        body: 'Seis pessoas de seis cidades diferentes, de Londrina a Salvador. Viraram clientes uma por dia, de 1º a 6 de novembro. Organizado demais para ser coincidência.',
      },
    },
    {
      id: 'j3-victims',
      title: 'As vítimas',
      concepts: ['JOIN com três tabelas'],
      briefing: [
        { from: 'natalia', text: 'O jurídico vai ligar para cada vítima hoje. Preciso dos nomes.' },
        {
          from: 'caio',
          text: 'Do PIX você chega na conta de origem, e da conta no cliente. Dá para encadear quantos JOINs precisar.',
        },
      ],
      task: 'Para cada PIX sem aparelho, mostre o nome da vítima (dono da conta de origem), o valor e o horário do PIX.',
      lesson: {
        title: 'Encadeando JOINs',
        body: 'Cada JOIN acrescenta uma tabela ao resultado, ligada a alguma das anteriores. O caminho aqui é transactions → accounts (pela conta de origem) → customers.',
        example:
          'SELECT c.full_name, d.platform, d.first_seen_at\nFROM devices d\nJOIN customers c ON c.id = d.customer_id\nJOIN accounts a ON a.customer_id = c.id\nLIMIT 5;',
      },
      solution: `SELECT c.full_name, t.amount, t.created_at FROM transactions t JOIN accounts a ON a.id = t.account_id JOIN customers c ON c.id = a.customer_id WHERE ${FRAUD}`,
      check: {},
      hints: [
        'transactions t JOIN accounts a ON a.id = t.account_id leva à conta de origem.',
        `Depois JOIN customers c ON c.id = a.customer_id, e filtre com WHERE ${FRAUD}.`,
        `SELECT c.full_name, t.amount, t.created_at FROM transactions t JOIN accounts a ON a.id = t.account_id JOIN customers c ON c.id = a.customer_id WHERE ${FRAUD};`,
      ],
      xp: 125,
      clue: {
        title: 'Clientes de confiança',
        body: 'Quarenta vítimas, quarenta pessoas diferentes: ninguém foi atacado duas vezes. Clientes de longa data, alguns desde 2019. Quem escolheu os alvos conhecia a base.',
      },
    },
    {
      id: 'j3-phone',
      title: 'Um celular',
      concepts: ['JOIN por chave estrangeira'],
      briefing: [
        { from: 'helena', text: 'Seis cadastros em seis cidades. Seis pessoas de verdade?' },
        { from: 'caio', text: 'devices também tem customer_id. Dá para ir da conta direto ao aparelho, sem passar por customers.' },
      ],
      task: `Para as contas ${MULES}, mostre o id da conta, a impressão digital (fingerprint) e a plataforma do aparelho do dono.`,
      lesson: {
        title: 'Qualquer coluna pode ligar tabelas',
        body: 'O JOIN não precisa ser pela chave primária. Duas tabelas que guardam o mesmo customer_id podem ser ligadas diretamente por essa coluna.',
        example: 'SELECT a.id, d.platform\nFROM accounts a\nJOIN devices d ON d.customer_id = a.customer_id\nLIMIT 5;',
      },
      solution: `SELECT a.id, d.fingerprint, d.platform FROM accounts a JOIN devices d ON d.customer_id = a.customer_id WHERE a.id IN (${MULES})`,
      check: {},
      hints: [
        'Ligue as duas por customer_id: d.customer_id = a.customer_id.',
        `FROM accounts a JOIN devices d ON d.customer_id = a.customer_id WHERE a.id IN (${MULES}).`,
        `SELECT a.id, d.fingerprint, d.platform FROM accounts a JOIN devices d ON d.customer_id = a.customer_id WHERE a.id IN (${MULES});`,
      ],
      xp: 125,
      clue: {
        title: 'Seis donos, um aparelho',
        body: 'Os seis cadastros usam o mesmo Android, com a mesma impressão digital. Não são seis pessoas: é uma só, operando seis contas.',
      },
    },
    {
      id: 'j3-intermediates',
      title: 'Os intermediários',
      concepts: ['JOIN', 'Revisão'],
      briefing: [
        { from: 'caio', text: 'Agora as duas contas do meio, 482 e 486.' },
        { from: 'helena', text: 'Quero saber se elas são tão novas quanto os laranjas.' },
      ],
      task: 'Para as contas 482 e 486, mostre o id da conta, o nome do dono e a data de abertura da conta (opened_at).',
      lesson: {
        title: 'De onde vem cada coluna',
        body: 'Quando duas tabelas têm colunas com o mesmo nome (as duas têm id e datas), o prefixo do apelido decide qual você quer: a.opened_at é a abertura da conta, c.created_at é o cadastro do cliente.',
        example: 'SELECT a.id, a.opened_at, c.created_at\nFROM accounts a\nJOIN customers c ON c.id = a.customer_id\nLIMIT 5;',
      },
      solution: 'SELECT a.id, c.full_name, a.opened_at FROM accounts a JOIN customers c ON c.id = a.customer_id WHERE a.id IN (482, 486)',
      check: {},
      hints: [
        'É o mesmo JOIN da primeira missão, com outras contas.',
        'A data da conta é a.opened_at.',
        'SELECT a.id, c.full_name, a.opened_at FROM accounts a JOIN customers c ON c.id = a.customer_id WHERE a.id IN (482, 486);',
      ],
      xp: 125,
      clue: {
        title: 'Montada em outubro',
        body: 'Otávio Santana Dias abriu a 482 em 18 de outubro; Paulo Pereira Teixeira, a 486, em 27 de outubro. A rede foi montada semanas antes do primeiro golpe.',
      },
    },
    {
      id: 'j3-night-shift',
      title: 'Plantão da madrugada',
      concepts: ['LEFT JOIN', 'Filtro no ON'],
      briefing: [
        {
          from: 'helena',
          text: 'Os PIX não saíram do app: foram lançados por dentro. Quero ver quem do banco consulta contas de cliente de madrugada.',
        },
        {
          from: 'caio',
          text: 'Lista todos os funcionários, inclusive quem tem zero acessos. INNER JOIN some com quem não tem par; LEFT JOIN mantém.',
        },
      ],
      task: 'Para cada um dos 14 funcionários, mostre o nome e quantos acessos a contas ele fez entre meia-noite e 5h59 (hora menor que 6), incluindo quem fez zero.',
      lesson: {
        title: 'LEFT JOIN',
        body: 'LEFT JOIN mantém todas as linhas da tabela da esquerda; quando não há par, as colunas da direita vêm NULL. Para não perder ninguém, o filtro da tabela da direita vai no ON, não no WHERE. E conte com COUNT(coluna_da_direita): COUNT(*) contaria a linha vazia como 1.',
        example: 'SELECT c.full_name, COUNT(d.id)\nFROM customers c\nLEFT JOIN devices d ON d.customer_id = c.id\nGROUP BY c.id, c.full_name;',
      },
      solution:
        'SELECT e.full_name, COUNT(l.id) FROM employees e LEFT JOIN access_logs l ON l.employee_id = e.id AND EXTRACT(HOUR FROM l.accessed_at) < 6 GROUP BY e.id, e.full_name',
      check: {},
      hints: [
        'FROM employees e LEFT JOIN access_logs l ON l.employee_id = e.id … e agrupe por funcionário.',
        'O filtro de horário vai dentro do ON: AND EXTRACT(HOUR FROM l.accessed_at) < 6. E conte COUNT(l.id), não COUNT(*).',
        'SELECT e.full_name, COUNT(l.id) FROM employees e LEFT JOIN access_logs l ON l.employee_id = e.id AND EXTRACT(HOUR FROM l.accessed_at) < 6 GROUP BY e.id, e.full_name;',
      ],
      xp: 150,
      clue: {
        title: 'Uma pessoa acordada',
        body: 'Treze funcionários com zero acessos de madrugada. Um com 59: Rafael Toledo, analista de Suporte N2. Helena lembra que o Suporte tem plantão. Pode ser só trabalho. Pode não ser.',
      },
    },
    {
      id: 'j3-alert-rule',
      title: 'Regra de alerta',
      concepts: ['LEFT JOIN … IS NULL'],
      briefing: [
        { from: 'caio', text: 'Quero transformar o que a gente aprendeu num alerta. Laranja não tem vida financeira: recebe PIX e nunca compra nada.' },
        { from: 'natalia', text: 'Se essa regra existisse em outubro, a gente teria pego isso no primeiro dia.' },
      ],
      task: 'Liste o id das contas abertas a partir de 1º de novembro de 2026 que não têm nenhuma compra com cartão (kind = \'card\').',
      lesson: {
        title: 'Achando o que não existe',
        body: 'LEFT JOIN seguido de WHERE direita.id IS NULL devolve só as linhas da esquerda que não encontraram par. É o jeito clássico de responder "quem nunca fez X".',
        example: 'SELECT c.full_name\nFROM customers c\nLEFT JOIN devices d ON d.customer_id = c.id\nWHERE d.id IS NULL;',
      },
      solution:
        "SELECT a.id FROM accounts a LEFT JOIN transactions t ON t.account_id = a.id AND t.kind = 'card' WHERE a.opened_at >= '2026-11-01' AND t.id IS NULL",
      check: {},
      hints: [
        "FROM accounts a LEFT JOIN transactions t ON t.account_id = a.id AND t.kind = 'card'.",
        "No WHERE: a.opened_at >= '2026-11-01' AND t.id IS NULL.",
        "SELECT a.id FROM accounts a LEFT JOIN transactions t ON t.account_id = a.id AND t.kind = 'card' WHERE a.opened_at >= '2026-11-01' AND t.id IS NULL;",
      ],
      xp: 150,
      clue: {
        title: 'Seis de seis',
        body: 'A regra devolve exatamente as seis contas-laranja, e nenhuma conta honesta. Caio vai colocá-la em produção ainda hoje.',
      },
    },
    {
      id: 'j3-end-of-pipe',
      title: 'O nome no fim do cano',
      concepts: ['A mesma tabela duas vezes', 'Tudo junto'],
      boss: true,
      briefing: [
        { from: 'helena', text: 'Agora a 414. Quero ver o caminho inteiro com nomes: quem mandou, quem recebeu, quanto.' },
        {
          from: 'caio',
          text: 'Origem e destino estão em accounts e customers. Você vai precisar dessas tabelas duas vezes, cada vez com um apelido.',
        },
        { from: 'helena', text: 'Sem ajuda.' },
      ],
      task: 'Para os PIX enviados pelas contas 482 e 486, mostre o nome de quem enviou, o nome de quem recebeu, a quantidade de PIX e o total, agrupando pelos dois nomes.',
      lesson: {
        title: 'Self join',
        body: 'A mesma tabela pode entrar duas vezes no FROM, desde que com apelidos diferentes. Aqui, accounts e customers aparecem uma vez para a origem do PIX e outra para o destino.',
        example:
          'SELECT o.full_name AS origem, d.full_name AS destino\nFROM transactions t\nJOIN accounts ao ON ao.id = t.account_id\nJOIN customers o ON o.id = ao.customer_id\nJOIN accounts ad ON ad.id = t.counterparty_account_id\nJOIN customers d ON d.id = ad.customer_id\nLIMIT 5;',
      },
      solution:
        'SELECT o.full_name, d.full_name, COUNT(*), SUM(t.amount) FROM transactions t JOIN accounts ao ON ao.id = t.account_id JOIN customers o ON o.id = ao.customer_id JOIN accounts ad ON ad.id = t.counterparty_account_id JOIN customers d ON d.id = ad.customer_id WHERE t.account_id IN (482, 486) GROUP BY o.full_name, d.full_name',
      check: {},
      hints: [],
      xp: 350,
      clue: {
        title: 'Renata Toledo Brandão',
        body: 'Otávio e Paulo mandaram R$ 180.820,52 para a mesma pessoa: Renata Toledo Brandão, cliente desde 2025. Toledo.',
      },
    },
  ],
  epilogue: [
    { from: 'helena', text: 'Toledo. Como o Rafael do Suporte.' },
    {
      from: 'caio',
      text: 'Sobrenome igual não prova nada. Mas um celular para seis contas, acessos de madrugada e agora isso… é coincidência demais.',
    },
    {
      from: 'natalia',
      text: 'Ninguém fala com o Rafael ainda. Antes, quero saber se cada uma das 40 vítimas foi aberta no sistema por ele antes do golpe. Amanhã.',
    },
  ],
}
