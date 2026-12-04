import type { Chapter } from '../../engine/types'

export const CHAPTER_1: Chapter = {
  id: 'jacaranda-1',
  number: 1,
  title: 'Primeiro dia',
  synopsis:
    'Segunda-feira, 30 de novembro. Você começa como analista de dados no Banco Jacarandá, e o time de Risco tem um problema: dinheiro sumindo de contas de clientes, aos poucos, há um mês.',
  missions: [
    {
      id: 'j1-badge',
      title: 'Crachá novo',
      concepts: ['SELECT', 'FROM'],
      briefing: [
        { from: 'helena', text: 'Bem-vindo ao Jacarandá. Não vou mentir: você chegou numa semana ruim.' },
        {
          from: 'helena',
          text: 'Desde o começo do mês, clientes reclamam de PIX que não fizeram. Pouco de cada vez, mas não para.',
        },
        {
          from: 'caio',
          text: 'Seu acesso ao banco já está liberado. Antes de investigar qualquer coisa, conheça a equipe: a tabela employees tem todo mundo.',
        },
      ],
      task: 'Mostre todas as colunas e todas as linhas da tabela employees.',
      lesson: {
        title: 'SELECT e FROM',
        body: 'Toda consulta diz o que você quer ver (SELECT) e de onde vem (FROM). O asterisco * significa “todas as colunas”. O ponto e vírgula no fim é opcional aqui.',
        example: 'SELECT *\nFROM customers;',
      },
      solution: 'SELECT * FROM employees',
      check: {},
      hints: ['A tabela se chama employees.', 'Use * para pedir todas as colunas.', 'SELECT * FROM employees;'],
      xp: 50,
      clue: {
        title: 'A equipe',
        body: 'Catorze pessoas com acesso ao sistema: Risco, Dados, Suporte, Atendimento, Produto. Guarde esses nomes.',
      },
    },
    {
      id: 'j1-essentials',
      title: 'Só o essencial',
      concepts: ['Colunas', 'AS'],
      briefing: [
        {
          from: 'helena',
          text: 'Preciso mandar pra diretoria a lista de quem tem acesso ao sistema. Sem e-mail, sem data de contratação: só nome e cargo.',
        },
        { from: 'caio', text: 'E a diretoria não lê cabeçalho em inglês. Renomeia as colunas.' },
      ],
      task: 'Liste o nome (full_name) e o cargo (role) de todos os funcionários, com as colunas chamadas nome e cargo.',
      lesson: {
        title: 'Escolhendo colunas e apelidos',
        body: 'Em vez de *, liste as colunas separadas por vírgula. Com AS você dá outro nome à coluna no resultado: os dados não mudam, só o cabeçalho.',
        example: 'SELECT full_name AS nome, city AS cidade\nFROM customers;',
      },
      solution: 'SELECT full_name AS nome, role AS cargo FROM employees',
      check: { columnNames: ['nome', 'cargo'] },
      hints: [
        'São duas colunas, nesta ordem: full_name e role.',
        'Depois de cada coluna, escreva AS e o novo nome.',
        'SELECT full_name AS nome, role AS cargo FROM employees;',
      ],
      xp: 75,
      clue: {
        title: 'Discrição',
        body: 'A diretoria pediu sigilo: só Helena, Caio e você sabem da investigação. Ninguém mais, nem do próprio Risco.',
      },
    },
    {
      id: 'j1-big-ones',
      title: 'Os valores altos',
      concepts: ['WHERE', 'Comparação'],
      briefing: [
        { from: 'helena', text: 'Primeiro instinto de todo mundo é olhar as transações grandes. Vamos tirar isso da frente.' },
        { from: 'caio', text: 'A tabela transactions guarda toda saída de dinheiro. amount é o valor em reais.' },
      ],
      task: 'Liste id, kind, amount e created_at das transações com valor acima de R$ 20.000.',
      lesson: {
        title: 'Filtrando com WHERE',
        body: 'WHERE deixa passar só as linhas que satisfazem a condição. Operadores: = , <> (diferente), >, <, >= e <=. Números vão sem aspas; textos e datas, entre aspas simples.',
        example: "SELECT full_name, city\nFROM customers\nWHERE state = 'MG';",
      },
      solution: 'SELECT id, kind, amount, created_at FROM transactions WHERE amount > 20000',
      check: {},
      hints: [
        'As colunas são id, kind, amount e created_at, da tabela transactions.',
        'Filtre com WHERE amount > …',
        'SELECT id, kind, amount, created_at FROM transactions WHERE amount > 20000;',
      ],
      xp: 100,
      clue: {
        title: 'Nada nos valores altos',
        body: 'Carro, reforma, viagem: as transações grandes são legítimas e passaram pelo alerta automático, que dispara para PIX a partir de R$ 5.000. Se existe fraude, ela está abaixo do radar.',
      },
    },
    {
      id: 'j1-sunday',
      title: 'O domingo',
      concepts: ['ORDER BY', 'LIMIT', 'AND'],
      briefing: [
        { from: 'helena', text: 'Ontem, domingo, entraram mais quatro reclamações. Quero ver o que saiu do banco nesse dia.' },
        {
          from: 'caio',
          text: "Datas vão entre aspas, no formato 'AAAA-MM-DD'. Para pegar um dia inteiro: maior ou igual ao dia, e menor que o dia seguinte.",
        },
      ],
      task: 'Mostre id, account_id, kind, amount e created_at das 10 maiores transações de 29/11/2026, da maior para a menor.',
      lesson: {
        title: 'ORDER BY, LIMIT e AND',
        body: 'ORDER BY ordena o resultado: ASC é crescente (o padrão) e DESC, decrescente. LIMIT corta depois de N linhas. AND junta duas condições no WHERE, e as duas precisam ser verdadeiras.',
        example:
          "SELECT full_name, created_at\nFROM customers\nWHERE created_at >= '2026-01-01' AND created_at < '2026-02-01'\nORDER BY created_at DESC\nLIMIT 5;",
      },
      solution:
        "SELECT id, account_id, kind, amount, created_at FROM transactions WHERE created_at >= '2026-11-29' AND created_at < '2026-11-30' ORDER BY amount DESC LIMIT 10",
      check: { orderMatters: true },
      hints: [
        "Filtre o dia com created_at >= '2026-11-29' AND created_at < '2026-11-30'.",
        'Ordene com ORDER BY amount DESC e corte com LIMIT 10.',
        "SELECT id, account_id, kind, amount, created_at FROM transactions WHERE created_at >= '2026-11-29' AND created_at < '2026-11-30' ORDER BY amount DESC LIMIT 10;",
      ],
      xp: 100,
      clue: {
        title: 'Logo abaixo do limite',
        body: 'Quatro PIX de madrugada entre R$ 4.800 e R$ 4.999,99. Ninguém manda R$ 4.982 às duas da manhã por acaso: quem fez isso conhece o limite do alerta.',
      },
    },
    {
      id: 'j1-under-radar',
      title: 'Abaixo do radar',
      concepts: ['BETWEEN', 'IN', 'OR'],
      briefing: [
        { from: 'caio', text: 'Se o padrão é ficar logo abaixo dos R$ 5.000, dá pra varrer o mês inteiro.' },
        { from: 'helena', text: 'Inclui boleto também. Se eu fosse o fraudador, variava o meio de pagamento.' },
      ],
      task: "Liste id, account_id, kind, amount e created_at das transações do tipo pix_out ou boleto com valor entre R$ 4.800 e R$ 4.999,99.",
      lesson: {
        title: 'BETWEEN, IN e OR',
        body: 'BETWEEN a AND b pega um intervalo incluindo as duas pontas. IN (…) é um atalho para várias igualdades ligadas por OR. Ao misturar AND com OR, use parênteses para não mudar o sentido.',
        example: "SELECT *\nFROM accounts\nWHERE type IN ('checking', 'savings')\n  AND balance BETWEEN 1000 AND 2000;",
      },
      solution:
        "SELECT id, account_id, kind, amount, created_at FROM transactions WHERE kind IN ('pix_out', 'boleto') AND amount BETWEEN 4800 AND 4999.99",
      check: {},
      hints: [
        "Para o tipo: kind IN ('pix_out', 'boleto').",
        'Para o valor: amount BETWEEN 4800 AND 4999.99. Junte as duas condições com AND.',
        "SELECT id, account_id, kind, amount, created_at FROM transactions WHERE kind IN ('pix_out', 'boleto') AND amount BETWEEN 4800 AND 4999.99;",
      ],
      xp: 100,
      clue: {
        title: 'O mês inteiro, sempre de madrugada',
        body: 'São 48 transações na faixa. As 8 em horário comercial são aluguel, faculdade e condomínio. As outras 40 são PIX entre 1h e 5h da manhã, espalhados por novembro.',
      },
    },
    {
      id: 'j1-jargon',
      title: 'Jargão de dentro',
      concepts: ['LIKE', 'ILIKE'],
      briefing: [
        {
          from: 'caio',
          text: "Olhei a descrição de alguns desses PIX. Cliente escreve 'aluguel', 'pizza', 'valeu'. Esses dizem 'ajuste operacional'.",
        },
        {
          from: 'helena',
          text: 'Isso é linguagem de back-office. Ache todas, e cuidado: o texto não vem sempre igual, às vezes está em maiúsculas.',
        },
      ],
      task: "Liste id, account_id, description e amount das transações cuja descrição contém 'ajuste operacional', sem diferenciar maiúsculas de minúsculas.",
      lesson: {
        title: 'LIKE e ILIKE',
        body: 'LIKE compara texto com um padrão: % significa “qualquer sequência de caracteres” e _ significa “exatamente um caractere”. LIKE diferencia maiúsculas; ILIKE, do Postgres, não.',
        example: "SELECT name\nFROM merchants\nWHERE name ILIKE '%posto%';",
      },
      solution: "SELECT id, account_id, description, amount FROM transactions WHERE description ILIKE '%ajuste operacional%'",
      check: {},
      hints: [
        'Use ILIKE em vez de LIKE para ignorar maiúsculas.',
        "Coloque % dos dois lados: '%ajuste operacional%'.",
        "SELECT id, account_id, description, amount FROM transactions WHERE description ILIKE '%ajuste operacional%';",
      ],
      xp: 100,
      clue: {
        title: 'Escrito por alguém de dentro',
        body: "As 40 transações da madrugada têm a mesma descrição, só variando maiúsculas. Ninguém de fora do banco usaria 'ajuste operacional'.",
      },
    },
    {
      id: 'j1-no-device',
      title: 'Sem aparelho',
      concepts: ['NULL', 'IS NULL'],
      briefing: [
        {
          from: 'caio',
          text: 'Toda transação feita pelo app grava o aparelho em device_id. Cartão e saque não têm aparelho, mas PIX sempre tem.',
        },
        { from: 'helena', text: 'Então me mostra PIX sem aparelho. E lembra: em SQL, vazio não é igual a nada.' },
      ],
      task: "Liste id, account_id, amount e created_at dos PIX (kind = 'pix_out') sem dispositivo registrado.",
      lesson: {
        title: 'NULL e IS NULL',
        body: 'NULL significa “sem valor”. Nada é igual a NULL, nem o próprio NULL: device_id = NULL nunca é verdadeiro. Para testar, use IS NULL ou IS NOT NULL.',
        example: 'SELECT id, description\nFROM transactions\nWHERE description IS NULL\nLIMIT 10;',
      },
      solution: "SELECT id, account_id, amount, created_at FROM transactions WHERE kind = 'pix_out' AND device_id IS NULL",
      check: {},
      hints: [
        'device_id = NULL não funciona: nada é igual a NULL.',
        "Combine kind = 'pix_out' com device_id IS NULL usando AND.",
        "SELECT id, account_id, amount, created_at FROM transactions WHERE kind = 'pix_out' AND device_id IS NULL;",
      ],
      xp: 100,
      clue: {
        title: 'Não saíram do app',
        body: 'Os mesmos 40 PIX, nenhum com aparelho. Não foram feitos de um celular: alguém lançou as transferências por dentro do sistema do banco.',
      },
    },
    {
      id: 'j1-follow-money',
      title: 'Para onde foi o dinheiro?',
      concepts: ['DISTINCT', 'Tudo junto'],
      boss: true,
      briefing: [
        { from: 'helena', text: 'Chega de olhar de onde o dinheiro sai. Quero saber para onde ele vai.' },
        {
          from: 'caio',
          text: 'counterparty_account_id é a conta que recebe o PIX. Se a mesma conta recebe várias vezes, ela aparece repetida. DISTINCT tira as repetições.',
        },
        { from: 'helena', text: 'Essa é com você. Sem ajuda.' },
      ],
      task: 'Liste, sem repetição, as contas de destino (counterparty_account_id) dos PIX sem dispositivo registrado.',
      lesson: {
        title: 'DISTINCT',
        body: 'SELECT DISTINCT remove as linhas repetidas do resultado. A comparação vale para a combinação de todas as colunas pedidas.',
        example: 'SELECT DISTINCT city\nFROM customers;',
      },
      solution: "SELECT DISTINCT counterparty_account_id FROM transactions WHERE kind = 'pix_out' AND device_id IS NULL",
      check: {},
      hints: [],
      xp: 250,
      clue: {
        title: 'Seis contas',
        body: 'Quase R$ 200 mil saíram de 40 vítimas e caíram em só seis contas. Toda conta tem um dono, e todo dono tem cadastro.',
      },
    },
  ],
  epilogue: [
    { from: 'helena', text: 'Seis contas. Para um primeiro dia, nada mal.' },
    { from: 'caio', text: 'Amanhã eu te mostro como cruzar tabelas. Essas contas têm dono, e dono tem cadastro, aparelho, histórico.' },
    { from: 'helena', text: 'Vai pra casa. E não comenta nada com ninguém do Suporte.' },
  ],
}
