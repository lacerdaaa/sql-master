import type { Chapter } from '../../engine/types'

const FRAUD = "kind = 'pix_out' AND device_id IS NULL"

export const CHAPTER_5: Chapter = {
  id: 'jacaranda-5',
  number: 5,
  title: 'Linha do tempo',
  synopsis:
    'Sexta, 4 de dezembro. A polícia pediu a linha do tempo completa: golpe por golpe, em ordem, com o acumulado. Agora cada linha precisa enxergar as vizinhas.',
  missions: [
    {
      id: 'j5-numbered',
      title: 'Golpe número um',
      concepts: ['ROW_NUMBER', 'OVER (ORDER BY)'],
      briefing: [
        { from: 'natalia', text: 'O delegado quer cada golpe numerado, do primeiro ao último. Sem pular nenhum.' },
        {
          from: 'caio',
          text: 'Window function: ela calcula um valor olhando para as outras linhas, mas sem juntar as linhas num grupo. ROW_NUMBER numera na ordem que você mandar.',
        },
      ],
      task: 'Para cada PIX sem aparelho, mostre o número do golpe em ordem cronológica (1 a 40), o horário, a conta de destino e o valor.',
      lesson: {
        title: 'Window functions e ROW_NUMBER',
        body: 'Uma window function usa OVER (…) para dizer em que ordem e sobre quais linhas olhar. Diferente do GROUP BY, ela não junta linhas: cada linha continua no resultado, agora com um valor a mais. ROW_NUMBER() OVER (ORDER BY coluna) numera 1, 2, 3…',
        example: 'SELECT ROW_NUMBER() OVER (ORDER BY created_at) AS n, full_name\nFROM customers;',
      },
      solution: `SELECT ROW_NUMBER() OVER (ORDER BY created_at) AS n, created_at, counterparty_account_id, amount FROM transactions WHERE ${FRAUD}`,
      check: {},
      hints: [
        'A numeração é ROW_NUMBER() OVER (ORDER BY created_at).',
        `As outras colunas são created_at, counterparty_account_id e amount, com o filtro de sempre: WHERE ${FRAUD}.`,
        `SELECT ROW_NUMBER() OVER (ORDER BY created_at) AS n, created_at, counterparty_account_id, amount FROM transactions WHERE ${FRAUD};`,
      ],
      xp: 150,
      clue: {
        title: 'Rodízio de destinos',
        body: 'Em ordem, os destinos seguem quase sempre a mesma sequência: 487, 488, 489, 490, 491, 492 e de volta para a 487. Só se invertem quando dois golpes caem na mesma noite. Alguém tinha uma lista e seguia a ordem.',
      },
    },
    {
      id: 'j5-running',
      title: 'Cem mil',
      concepts: ['SUM OVER', 'Soma acumulada'],
      briefing: [
        { from: 'helena', text: 'Quero saber em que golpe o prejuízo passou de R$ 100 mil. Foi aí que a gente deveria ter percebido.' },
        { from: 'caio', text: 'SUM também funciona como window function. Com ORDER BY dentro do OVER, ela vira uma soma acumulada.' },
      ],
      task: 'Para cada PIX sem aparelho, mostre id, horário, valor e o total acumulado até ele, em ordem cronológica.',
      lesson: {
        title: 'Soma acumulada',
        body: 'SUM(coluna) OVER (ORDER BY outra) soma da primeira linha até a atual, seguindo a ordem do OVER. É o saldo que vai se formando linha a linha. Funciona igual com COUNT, AVG, MIN e MAX.',
        example: 'SELECT created_at, balance,\n       SUM(balance) OVER (ORDER BY created_at) AS acumulado\nFROM accounts;',
      },
      solution: `SELECT id, created_at, amount, SUM(amount) OVER (ORDER BY created_at) AS acumulado FROM transactions WHERE ${FRAUD}`,
      check: {},
      hints: [
        'O acumulado é SUM(amount) OVER (ORDER BY created_at).',
        'As colunas são id, created_at, amount e o acumulado.',
        `SELECT id, created_at, amount, SUM(amount) OVER (ORDER BY created_at) AS acumulado FROM transactions WHERE ${FRAUD};`,
      ],
      xp: 150,
      clue: {
        title: 'O 21º golpe',
        body: 'O prejuízo passou de R$ 100 mil no 21º golpe, em 18 de novembro. A partir daí, cada noite só aumentou a conta.',
      },
    },
    {
      id: 'j5-gaps',
      title: 'As pausas',
      concepts: ['LAG', 'Window dentro de CTE'],
      briefing: [
        { from: 'caio', text: 'Quero o intervalo entre um golpe e o anterior. LAG pega o valor da linha de antes.' },
        { from: 'helena', text: 'Se ele parou por uma semana, pode ter sido férias. Isso a gente cruza com o RH.' },
      ],
      task: 'Calcule, para cada PIX sem aparelho, o tempo desde o golpe anterior. Depois mostre, em uma linha, o menor e o maior desses intervalos.',
      lesson: {
        title: 'LAG e LEAD',
        body: 'LAG(coluna) OVER (ORDER BY …) devolve o valor da linha anterior; LEAD, o da próxima. Na primeira linha, LAG é NULL. Window functions não podem ir direto dentro de MIN ou MAX: calcule numa CTE e agregue por fora.',
        example:
          'WITH t AS (\n  SELECT created_at - LAG(created_at) OVER (ORDER BY created_at) AS intervalo\n  FROM customers\n)\nSELECT MAX(intervalo) FROM t;',
      },
      solution: `WITH f AS (SELECT created_at - LAG(created_at) OVER (ORDER BY created_at) AS gap FROM transactions WHERE ${FRAUD}) SELECT MIN(gap), MAX(gap) FROM f`,
      check: {},
      hints: [
        'O intervalo é created_at - LAG(created_at) OVER (ORDER BY created_at).',
        'Coloque esse cálculo numa CTE e, por fora, use MIN e MAX (o NULL da primeira linha é ignorado).',
        `WITH f AS (SELECT created_at - LAG(created_at) OVER (ORDER BY created_at) AS gap FROM transactions WHERE ${FRAUD}) SELECT MIN(gap), MAX(gap) FROM f;`,
      ],
      xp: 150,
      clue: {
        title: 'Nunca dois dias',
        body: 'A maior pausa foi de 1 dia e 23 horas. Nunca dois dias inteiros sem golpe, e nada de férias. O menor intervalo, 25 minutos, foi numa noite em que ele atacou duas vezes seguidas.',
      },
    },
    {
      id: 'j5-top-losses',
      title: 'Os centavos',
      concepts: ['RANK', 'Filtrar uma window'],
      briefing: [
        { from: 'natalia', text: 'O jurídico vai começar o ressarcimento pelas três maiores perdas.' },
        { from: 'caio', text: 'RANK dá a posição. Para ficar só com o pódio, calcule numa CTE e filtre por fora: window function não pode ir no WHERE.' },
      ],
      task: 'Mostre o nome da vítima, o valor e a posição no ranking dos três maiores PIX sem aparelho (maior valor em 1º).',
      lesson: {
        title: 'RANK e DENSE_RANK',
        body: 'RANK() OVER (ORDER BY coluna DESC) dá a posição de cada linha; empates recebem a mesma posição e a seguinte pula (1, 1, 3). DENSE_RANK não pula (1, 1, 2). O WHERE roda antes das window functions, por isso o filtro pela posição fica numa consulta de fora.',
        example:
          'WITH r AS (\n  SELECT full_name, RANK() OVER (ORDER BY created_at) AS pos\n  FROM customers\n)\nSELECT * FROM r WHERE pos <= 5;',
      },
      solution:
        "WITH r AS (SELECT c.full_name, t.amount, RANK() OVER (ORDER BY t.amount DESC) AS pos FROM transactions t JOIN accounts a ON a.id = t.account_id JOIN customers c ON c.id = a.customer_id WHERE t.kind = 'pix_out' AND t.device_id IS NULL) SELECT full_name, amount, pos FROM r WHERE pos <= 3",
      check: {},
      hints: [
        'O nome vem de JOIN accounts e JOIN customers, como no capítulo 3. A posição é RANK() OVER (ORDER BY t.amount DESC).',
        'Ponha tudo numa CTE e, por fora, filtre WHERE pos <= 3.',
        "WITH r AS (SELECT c.full_name, t.amount, RANK() OVER (ORDER BY t.amount DESC) AS pos FROM transactions t JOIN accounts a ON a.id = t.account_id JOIN customers c ON c.id = a.customer_id WHERE t.kind = 'pix_out' AND t.device_id IS NULL) SELECT full_name, amount, pos FROM r WHERE pos <= 3;",
      ],
      xp: 150,
      clue: {
        title: 'Setenta e nove centavos',
        body: 'A maior perda foi de R$ 4.999,21: setenta e nove centavos abaixo do alerta. Quem lançou sabia o limite exato, e quem sabe o limite exato trabalha aqui.',
      },
    },
    {
      id: 'j5-first-per-mule',
      title: 'Entrando em operação',
      concepts: ['PARTITION BY'],
      briefing: [
        { from: 'helena', text: 'Cada laranja foi aberta num dia. Quero ver quando cada uma recebeu o primeiro golpe.' },
        { from: 'caio', text: 'PARTITION BY reinicia a numeração para cada grupo. Numera os PIX dentro de cada conta de destino e fica com o número 1.' },
      ],
      task: 'Para cada conta de destino dos PIX sem aparelho, mostre a conta, o horário e o valor do primeiro PIX que ela recebeu.',
      lesson: {
        title: 'PARTITION BY',
        body: 'OVER (PARTITION BY a ORDER BY b) divide as linhas em grupos por a e aplica a window dentro de cada grupo. ROW_NUMBER volta a 1 em cada grupo, o que é o jeito clássico de pegar "o primeiro de cada".',
        example:
          'WITH r AS (\n  SELECT customer_id, platform,\n         ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY first_seen_at) AS n\n  FROM devices\n)\nSELECT * FROM r WHERE n = 1;',
      },
      solution: `WITH r AS (SELECT counterparty_account_id, created_at, amount, ROW_NUMBER() OVER (PARTITION BY counterparty_account_id ORDER BY created_at) AS n FROM transactions WHERE ${FRAUD}) SELECT counterparty_account_id, created_at, amount FROM r WHERE n = 1`,
      check: {},
      hints: [
        'Numere com ROW_NUMBER() OVER (PARTITION BY counterparty_account_id ORDER BY created_at).',
        'Numa CTE, e por fora fique com WHERE n = 1.',
        `WITH r AS (SELECT counterparty_account_id, created_at, amount, ROW_NUMBER() OVER (PARTITION BY counterparty_account_id ORDER BY created_at) AS n FROM transactions WHERE ${FRAUD}) SELECT counterparty_account_id, created_at, amount FROM r WHERE n = 1;`,
      ],
      xp: 175,
      clue: {
        title: 'Uma por vez',
        body: 'As seis entraram em operação uma a uma, entre 3 e 7 de novembro, sempre poucos dias depois do cadastro. Abrir, esperar, usar.',
      },
    },
    {
      id: 'j5-nights',
      title: 'Noite a noite',
      concepts: ['Window sobre GROUP BY'],
      briefing: [
        { from: 'natalia', text: 'Para o relatório do conselho: uma linha por noite, com o total da noite e o total acumulado até ela.' },
        {
          from: 'caio',
          text: 'Primeiro agrupa por noite, depois a window soma os totais das noites. Dá para pôr uma agregação dentro de uma window: SUM(SUM(amount)) OVER (…).',
        },
      ],
      task: 'Para cada noite com golpe, mostre a data, quantos golpes houve, o total da noite e o total acumulado até aquela noite.',
      lesson: {
        title: 'Agregação e window juntas',
        body: 'O GROUP BY acontece antes das window functions. Por isso, depois de agrupar, a window enxerga uma linha por grupo e pode usar as agregações: SUM(SUM(x)) OVER (ORDER BY …) acumula os totais de cada grupo.',
        example:
          'SELECT state, COUNT(*),\n       SUM(COUNT(*)) OVER (ORDER BY state) AS acumulado\nFROM customers\nGROUP BY state;',
      },
      solution: `SELECT created_at::date AS noite, COUNT(*), SUM(amount), SUM(SUM(amount)) OVER (ORDER BY created_at::date) AS acumulado FROM transactions WHERE ${FRAUD} GROUP BY created_at::date`,
      check: {},
      hints: [
        'Agrupe por created_at::date e conte e some como no capítulo 2.',
        'O acumulado é SUM(SUM(amount)) OVER (ORDER BY created_at::date).',
        `SELECT created_at::date AS noite, COUNT(*), SUM(amount), SUM(SUM(amount)) OVER (ORDER BY created_at::date) AS acumulado FROM transactions WHERE ${FRAUD} GROUP BY created_at::date;`,
      ],
      xp: 175,
      clue: {
        title: 'O pior domingo',
        body: 'O domingo, 29 de novembro, foi a pior noite: quatro golpes e R$ 19.764,95, o dobro de qualquer outra. Na sexta seguinte, ele seria pego.',
      },
    },
    {
      id: 'j5-police-report',
      title: 'Relatório para a polícia',
      concepts: ['JOIN + windows', 'Tudo junto'],
      boss: true,
      briefing: [
        {
          from: 'natalia',
          text: 'Última peça antes de o delegado chegar: uma linha por golpe, numerada, com horário, nome da vítima, conta que recebeu, valor e acumulado.',
        },
        { from: 'helena', text: 'Isso é o que vai para o processo. Sem ajuda.' },
      ],
      task: 'Para cada PIX sem aparelho, mostre: o número do golpe em ordem cronológica, o horário, o nome da vítima, a conta de destino, o valor e o total acumulado até ele.',
      lesson: {
        title: 'Juntando tudo',
        body: 'JOINs montam as linhas; o WHERE filtra; as window functions são calculadas no fim, sobre o resultado. Várias windows na mesma consulta podem ter OVER diferentes ou iguais.',
        example:
          'SELECT ROW_NUMBER() OVER (ORDER BY a.opened_at) AS n,\n       c.full_name, a.balance,\n       SUM(a.balance) OVER (ORDER BY a.opened_at) AS acumulado\nFROM accounts a\nJOIN customers c ON c.id = a.customer_id;',
      },
      solution:
        "SELECT ROW_NUMBER() OVER (ORDER BY t.created_at) AS n, t.created_at, c.full_name, t.counterparty_account_id, t.amount, SUM(t.amount) OVER (ORDER BY t.created_at) AS acumulado FROM transactions t JOIN accounts a ON a.id = t.account_id JOIN customers c ON c.id = a.customer_id WHERE t.kind = 'pix_out' AND t.device_id IS NULL",
      check: {},
      hints: [],
      xp: 400,
      clue: {
        title: 'Processo montado',
        body: 'Quarenta linhas, do golpe nº 1, em 3 de novembro, ao nº 40, no domingo, somando R$ 196.224,15. Cada uma com a vítima, a conta que recebeu e o horário exato.',
      },
    },
  ],
  epilogue: [
    { from: 'natalia', text: 'O delegado levou o relatório. O Rafael foi afastado hoje à tarde, e o acesso dele, cortado.' },
    {
      from: 'helena',
      text: 'Ele não montou seis contas em seis cidades sozinho. Alguém abriu os cadastros, e alguém recebe no fim. A Renata.',
    },
    {
      from: 'caio',
      text: 'Segunda-feira a gente segue cada real até o fim da cadeia, salto por salto, com uma consulta que chama ela mesma. CTE recursiva.',
    },
  ],
}
