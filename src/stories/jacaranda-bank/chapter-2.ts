import type { Chapter } from '../../engine/types'

const FRAUD = "kind = 'pix_out' AND device_id IS NULL"
const MULES = '487, 488, 489, 490, 491, 492'

export const CHAPTER_2: Chapter = {
  id: 'jacaranda-2',
  number: 2,
  title: 'O padrão',
  synopsis:
    'Terça, 1º de dezembro. A diretoria quer números até o fim do dia. Seis contas receberam o dinheiro; agora é medir o estrago e seguir o dinheiro para a frente.',
  missions: [
    {
      id: 'j2-damage',
      title: 'O tamanho do rombo',
      concepts: ['COUNT', 'SUM', 'AVG', 'MIN', 'MAX'],
      briefing: [
        {
          from: 'natalia',
          text: 'Helena me contou do caso. Antes de qualquer coisa, preciso de um número: quanto saiu, em quantas transações, desde quando.',
        },
        {
          from: 'caio',
          text: 'Isso é agregação: em vez de listar linhas, você resume todas numa só. Os PIX sem aparelho de ontem continuam sendo nosso recorte.',
        },
      ],
      task: 'Em uma única linha, mostre dos PIX sem aparelho: a quantidade, a soma dos valores, a média, o primeiro e o último horário.',
      lesson: {
        title: 'Funções de agregação',
        body: 'COUNT(*) conta linhas, SUM soma, AVG tira a média, MIN e MAX pegam o menor e o maior valor (servem para datas também). Sem GROUP BY, elas resumem todas as linhas filtradas numa linha só. ROUND(valor, 2) arredonda para duas casas.',
        example: "SELECT COUNT(*), SUM(balance), ROUND(AVG(balance), 2), MAX(opened_at)\nFROM accounts\nWHERE type = 'savings';",
      },
      solution: `SELECT COUNT(*), SUM(amount), ROUND(AVG(amount), 2), MIN(created_at), MAX(created_at) FROM transactions WHERE ${FRAUD}`,
      check: {},
      hints: [
        `O filtro é o mesmo de ontem: WHERE ${FRAUD}.`,
        'São cinco colunas: COUNT(*), SUM(amount), AVG(amount), MIN(created_at) e MAX(created_at).',
        `SELECT COUNT(*), SUM(amount), ROUND(AVG(amount), 2), MIN(created_at), MAX(created_at) FROM transactions WHERE ${FRAUD};`,
      ],
      xp: 100,
      clue: {
        title: 'R$ 196.224,15',
        body: 'Quarenta PIX, média de R$ 4.905,60. O primeiro saiu em 3 de novembro, de madrugada; o último, no domingo. Quase um mês sem ninguém perceber.',
      },
    },
    {
      id: 'j2-split',
      title: 'Divisão do bolo',
      concepts: ['GROUP BY'],
      briefing: [
        { from: 'helena', text: 'Seis contas receberam. Quero saber quanto foi para cada uma.' },
        {
          from: 'caio',
          text: 'GROUP BY separa as linhas em grupos e aplica a agregação em cada grupo. Agrupa pela conta de destino.',
        },
      ],
      task: 'Para cada conta de destino (counterparty_account_id) dos PIX sem aparelho, mostre quantos PIX recebeu e o total recebido.',
      lesson: {
        title: 'GROUP BY',
        body: 'GROUP BY coluna gera uma linha por valor distinto dessa coluna, e as agregações passam a ser calculadas dentro de cada grupo. Toda coluna do SELECT que não está dentro de uma agregação precisa estar no GROUP BY.',
        example: 'SELECT state, COUNT(*)\nFROM customers\nGROUP BY state;',
      },
      solution: `SELECT counterparty_account_id, COUNT(*), SUM(amount) FROM transactions WHERE ${FRAUD} GROUP BY counterparty_account_id`,
      check: {},
      hints: [
        'São três colunas: counterparty_account_id, COUNT(*) e SUM(amount).',
        'O GROUP BY vem depois do WHERE: GROUP BY counterparty_account_id.',
        `SELECT counterparty_account_id, COUNT(*), SUM(amount) FROM transactions WHERE ${FRAUD} GROUP BY counterparty_account_id;`,
      ],
      xp: 100,
      clue: {
        title: 'Rodízio',
        body: 'Sete, sete, sete, sete, seis e seis PIX: cerca de R$ 30 mil para cada conta. Uma divisão regular demais para ser acaso. Alguém está alternando os destinos de propósito.',
      },
    },
    {
      id: 'j2-pop-up',
      title: 'Contas de ocasião',
      concepts: ['IN', 'MIN/MAX em datas'],
      briefing: [
        { from: 'helena', text: `Anotei as seis contas no caderno: ${MULES}. Quero saber quando nasceram e quanto têm hoje.` },
        { from: 'caio', text: 'Isso está na tabela accounts. Abertura em opened_at, saldo em balance.' },
      ],
      task: `Para as contas ${MULES}, mostre em uma linha: a abertura mais antiga, a abertura mais recente e o maior saldo atual.`,
      lesson: {
        title: 'Agregando um recorte',
        body: 'Agregações funcionam em qualquer tabela e com qualquer filtro. Combine IN para escolher as linhas com MIN e MAX para achar os extremos, inclusive de datas.',
        example: "SELECT MIN(hired_at), MAX(hired_at)\nFROM employees\nWHERE team IN ('Risco', 'Dados');",
      },
      solution: `SELECT MIN(opened_at), MAX(opened_at), MAX(balance) FROM accounts WHERE id IN (${MULES})`,
      check: {},
      hints: [
        `Filtre a tabela accounts com WHERE id IN (${MULES}).`,
        'As colunas são MIN(opened_at), MAX(opened_at) e MAX(balance).',
        `SELECT MIN(opened_at), MAX(opened_at), MAX(balance) FROM accounts WHERE id IN (${MULES});`,
      ],
      xp: 100,
      clue: {
        title: 'Recebem e esvaziam',
        body: 'As seis foram abertas entre 1º e 6 de novembro, colado no primeiro golpe. Nenhuma tem mais de R$ 300 hoje: o dinheiro entra e sai no mesmo dia.',
      },
    },
    {
      id: 'j2-clock',
      title: 'O relógio',
      concepts: ['EXTRACT', 'GROUP BY expressão'],
      briefing: [
        { from: 'caio', text: 'Todo mundo fala em "madrugada". Vamos ver o horário exato, hora por hora.' },
        { from: 'helena', text: 'Se tem um horário preferido, tem uma rotina. E rotina tem dono.' },
      ],
      task: 'Para os PIX sem aparelho, mostre cada hora do dia em que houve golpe (de 0 a 23) e quantos PIX saíram em cada uma, em ordem de hora.',
      lesson: {
        title: 'EXTRACT e agrupamento por expressão',
        body: 'EXTRACT(HOUR FROM created_at) devolve só a hora de um timestamp; também existe DAY, MONTH, DOW (dia da semana). Dá para agrupar por uma expressão, ou pelo apelido que você deu a ela.',
        example: 'SELECT EXTRACT(MONTH FROM created_at) AS mes, COUNT(*)\nFROM customers\nGROUP BY mes\nORDER BY mes;',
      },
      solution: `SELECT EXTRACT(HOUR FROM created_at) AS hora, COUNT(*) FROM transactions WHERE ${FRAUD} GROUP BY hora ORDER BY hora`,
      check: { orderMatters: true },
      hints: [
        'A hora sai de EXTRACT(HOUR FROM created_at). Dê a ela um apelido com AS hora.',
        'Agrupe e ordene pelo apelido: GROUP BY hora ORDER BY hora.',
        `SELECT EXTRACT(HOUR FROM created_at) AS hora, COUNT(*) FROM transactions WHERE ${FRAUD} GROUP BY hora ORDER BY hora;`,
      ],
      xp: 100,
      clue: {
        title: 'Entre 1h e 5h',
        body: 'Nenhum golpe antes da 1h ou depois das 4h59. Quatro horas por noite, sempre as mesmas. Quem no banco trabalha nesse horário?',
      },
    },
    {
      id: 'j2-nights',
      title: 'Noite após noite',
      concepts: ['::date', 'HAVING'],
      briefing: [
        { from: 'natalia', text: 'Isso acontece toda noite? Preciso saber se está piorando.' },
        {
          from: 'caio',
          text: 'Converta o horário em data com ::date e agrupe por ela. Para filtrar grupos, e não linhas, o WHERE não serve: é HAVING.',
        },
      ],
      task: 'Liste as noites (a data dos PIX sem aparelho) em que houve dois ou mais golpes, com a quantidade de cada noite, em ordem de data.',
      lesson: {
        title: 'HAVING',
        body: 'WHERE filtra linhas antes de agrupar; HAVING filtra grupos depois, e por isso pode usar agregações: HAVING COUNT(*) >= 2. created_at::date converte o timestamp em data, descartando o horário.',
        example: 'SELECT city, COUNT(*)\nFROM customers\nGROUP BY city\nHAVING COUNT(*) > 30;',
      },
      solution: `SELECT created_at::date AS noite, COUNT(*) FROM transactions WHERE ${FRAUD} GROUP BY noite HAVING COUNT(*) >= 2 ORDER BY noite`,
      check: { orderMatters: true },
      hints: [
        'A data sai de created_at::date. Agrupe por ela.',
        'Depois do GROUP BY, filtre os grupos com HAVING COUNT(*) >= 2, e ordene pela data.',
        `SELECT created_at::date AS noite, COUNT(*) FROM transactions WHERE ${FRAUD} GROUP BY noite HAVING COUNT(*) >= 2 ORDER BY noite;`,
      ],
      xp: 125,
      clue: {
        title: 'Acelerando',
        body: 'Houve golpe em 25 noites de novembro; em 13 delas, dois ou mais. No domingo foram quatro, o recorde. Quem está fazendo isso ficou confiante.',
      },
    },
    {
      id: 'j2-mules-out',
      title: 'Pra onde os laranjas mandam',
      concepts: ['GROUP BY em duas colunas'],
      briefing: [
        { from: 'helena', text: 'Se as seis contas esvaziam no mesmo dia, o dinheiro foi para algum lugar.' },
        { from: 'caio', text: 'Agora elas são a origem: account_id. Agrupe pela conta de origem e pela de destino ao mesmo tempo.' },
      ],
      task: `Para os PIX enviados pelas contas ${MULES}, mostre cada par conta de origem e conta de destino, com a quantidade de PIX e o total.`,
      lesson: {
        title: 'Agrupando por mais de uma coluna',
        body: 'GROUP BY a, b cria um grupo para cada combinação de valores de a e b. É o jeito de responder "quanto foi de quem para quem".',
        example: 'SELECT employee_id, action, COUNT(*)\nFROM access_logs\nGROUP BY employee_id, action;',
      },
      solution: `SELECT account_id, counterparty_account_id, COUNT(*), SUM(amount) FROM transactions WHERE account_id IN (${MULES}) AND kind = 'pix_out' GROUP BY account_id, counterparty_account_id`,
      check: {},
      hints: [
        `Filtre a origem com account_id IN (${MULES}) e kind = 'pix_out'.`,
        'Agrupe pelas duas: GROUP BY account_id, counterparty_account_id.',
        `SELECT account_id, counterparty_account_id, COUNT(*), SUM(amount) FROM transactions WHERE account_id IN (${MULES}) AND kind = 'pix_out' GROUP BY account_id, counterparty_account_id;`,
      ],
      xp: 125,
      clue: {
        title: 'Duas contas',
        body: 'As seis contas repassam cerca de 95% do que recebem em poucas horas, e sempre para os mesmos dois destinos: as contas 482 e 486.',
      },
    },
    {
      id: 'j2-second-hop',
      title: 'O segundo salto',
      concepts: ['COUNT(DISTINCT)'],
      briefing: [
        { from: 'caio', text: 'A 482 e a 486 são o próximo elo. Quero saber para quantos lugares diferentes elas mandam.' },
        { from: 'helena', text: 'Se forem muitos, o dinheiro se espalhou. Se for um só, a gente achou o fim do cano.' },
      ],
      task: 'Para cada uma das contas 482 e 486, mostre quantos PIX enviou, para quantos destinos diferentes e o total enviado.',
      lesson: {
        title: 'COUNT(DISTINCT)',
        body: 'COUNT(*) conta linhas; COUNT(DISTINCT coluna) conta valores diferentes, ignorando repetições e NULL.',
        example: 'SELECT employee_id, COUNT(DISTINCT account_id)\nFROM access_logs\nGROUP BY employee_id;',
      },
      solution:
        "SELECT account_id, COUNT(*), COUNT(DISTINCT counterparty_account_id), SUM(amount) FROM transactions WHERE account_id IN (482, 486) AND kind = 'pix_out' GROUP BY account_id",
      check: {},
      hints: [
        "Filtre com account_id IN (482, 486) AND kind = 'pix_out', e agrupe por account_id.",
        'As agregações são COUNT(*), COUNT(DISTINCT counterparty_account_id) e SUM(amount).',
        "SELECT account_id, COUNT(*), COUNT(DISTINCT counterparty_account_id), SUM(amount) FROM transactions WHERE account_id IN (482, 486) AND kind = 'pix_out' GROUP BY account_id;",
      ],
      xp: 125,
      clue: {
        title: 'Um destino só',
        body: 'Cada uma manda tudo para um único lugar. Caio confere: é o mesmo lugar para as duas, a conta 414.',
      },
    },
    {
      id: 'j2-funnel',
      title: 'O funil',
      concepts: ['HAVING SUM', 'Tudo junto'],
      boss: true,
      briefing: [
        {
          from: 'natalia',
          text: 'Antes de eu levar isso para o conselho: tem certeza de que a 414 é o fim? Quero ver quem concentra dinheiro no banco inteiro.',
        },
        { from: 'caio', text: 'Sem recorte de fraude dessa vez. Todos os PIX do mês.' },
        { from: 'helena', text: 'Essa é com você.' },
      ],
      task: 'Liste as contas que receberam mais de R$ 40.000 em PIX em novembro, somando todos os PIX do banco, com o total recebido por cada uma.',
      lesson: {
        title: 'Juntando tudo',
        body: 'WHERE escolhe as linhas, GROUP BY forma os grupos, HAVING escolhe os grupos. A ordem de escrita é sempre SELECT, FROM, WHERE, GROUP BY, HAVING, ORDER BY.',
        example: "SELECT account_id, SUM(amount)\nFROM transactions\nWHERE kind = 'card'\nGROUP BY account_id\nHAVING SUM(amount) > 10000;",
      },
      solution:
        "SELECT counterparty_account_id, SUM(amount) FROM transactions WHERE kind = 'pix_out' GROUP BY counterparty_account_id HAVING SUM(amount) > 40000",
      check: {},
      hints: [],
      xp: 300,
      clue: {
        title: 'O fim do cano',
        body: 'Só três contas no banco inteiro passam de R$ 40 mil: 482, 486 e 414. Os laranjas nem aparecem, porque só seguram o dinheiro por algumas horas. O caminho é 40 vítimas, 6 laranjas, 2 intermediárias e uma conta final, aberta em 2025, sem cara de golpe.',
      },
    },
  ],
  epilogue: [
    { from: 'natalia', text: 'Vou levar isso ao conselho amanhã cedo. Bom trabalho.' },
    { from: 'caio', text: 'Amanhã a gente aprende JOIN. A 414 tem dono, e dono tem nome.' },
    { from: 'helena', text: 'E eu quero saber quem aqui dentro olhou essas contas no sistema.' },
  ],
}
