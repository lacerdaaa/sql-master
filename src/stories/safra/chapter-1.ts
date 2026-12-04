import type { Chapter } from '../../engine/types'

const ISO = "'^\\d{4}-\\d{2}-\\d{2}$'"
const BR = "'^\\d{2}/\\d{2}/\\d{4}$'"
const PLAIN_NUMBER = "'^\\d+(\\.\\d+)?$'"
const NORMALIZE = (col: string) => `regexp_replace(UPPER(${col}), '[^A-Z0-9]', '', 'g')`

const COUNTS = `SELECT 'raw_producers' AS tabela, COUNT(*) FROM raw_producers
UNION ALL SELECT 'raw_contracts', COUNT(*) FROM raw_contracts
UNION ALL SELECT 'raw_scale_tickets', COUNT(*) FROM raw_scale_tickets
UNION ALL SELECT 'raw_payments', COUNT(*) FROM raw_payments`

const ORPHANS = `SELECT
  COUNT(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM raw_contracts c WHERE c.contract_number = t.contract_number)) AS sem_par_exato,
  COUNT(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM raw_contracts c WHERE ${NORMALIZE('c.contract_number')} = ${NORMALIZE('t.contract_number')})) AS sem_par_normalizado
FROM raw_scale_tickets t
WHERE TRIM(t.contract_number) <> ''`

const REPORT = `SELECT 'documentos duplicados' AS checagem, COUNT(*) FROM (SELECT regexp_replace(document, '\\D', '', 'g') FROM raw_producers GROUP BY 1 HAVING COUNT(*) > 1) d
UNION ALL SELECT 'tickets reenviados', COUNT(*) FROM (SELECT ticket_id FROM raw_scale_tickets GROUP BY ticket_id HAVING COUNT(*) > 1) r
UNION ALL SELECT 'datas fora do padrão', COUNT(*) FROM raw_contracts WHERE NOT signed_at ~ ${ISO}
UNION ALL SELECT 'volumes inválidos', COUNT(*) FROM raw_contracts WHERE NOT volume_tons ~ ${PLAIN_NUMBER}`

export const CHAPTER_1: Chapter = {
  id: 'safra-1',
  number: 1,
  title: 'Conhecendo as fontes',
  synopsis:
    'Segunda, 6 de julho de 2026. Você começa no time de dados da Grão Alto Trading, que vai montar o primeiro data warehouse da empresa. Antes de carregar qualquer coisa, é preciso saber o que existe nas fontes, e o que está errado nelas.',
  missions: [
    {
      id: 's1-counts',
      title: 'Quanto tem em cada caixa',
      concepts: ['UNION ALL'],
      briefing: [
        {
          from: 'bianca',
          text: 'Bem-vindo. Os três sistemas da empresa (contratos, balança e financeiro) exportaram tudo para o banco. Ninguém nunca juntou esses dados. É isso que a gente vai fazer.',
        },
        { from: 'bianca', text: 'Primeiro passo de qualquer projeto de dados: quanto tem em cada tabela. Numa consulta só.' },
      ],
      task: 'Mostre, numa única consulta, o nome de cada uma das quatro tabelas raw_ e quantas linhas ela tem. Escreva o nome da tabela como texto: raw_producers, raw_contracts, raw_scale_tickets e raw_payments.',
      lesson: {
        title: 'UNION ALL',
        body: 'UNION ALL empilha os resultados de várias consultas, uma embaixo da outra. Todas precisam ter o mesmo número de colunas, com tipos compatíveis; os nomes vêm da primeira. UNION (sem ALL) também remove linhas repetidas, o que custa mais e nem sempre é o que você quer.',
        example: "SELECT 'clientes' AS tabela, COUNT(*) FROM customers\nUNION ALL\nSELECT 'pedidos', COUNT(*) FROM orders;",
      },
      solution: COUNTS,
      check: {},
      hints: [
        "Cada linha é um SELECT com um texto fixo e um COUNT(*), por exemplo SELECT 'raw_producers' AS tabela, COUNT(*) FROM raw_producers.",
        'Junte os quatro SELECTs com UNION ALL entre eles.',
        `${COUNTS};`,
      ],
      xp: 100,
      clue: {
        title: 'O tamanho do problema',
        body: '128 produtores, 300 contratos, 4.030 pesagens e 1.201 pagamentos. Parece pouco para três sistemas inteiros. Vamos ver se é pouco mesmo.',
      },
    },
    {
      id: 's1-blanks',
      title: 'Vazio não é nulo',
      concepts: ['NULL', "''", 'FILTER'],
      briefing: [
        {
          from: 'valdir',
          text: 'Na balança, o motorista informa o contrato. Às vezes ele não sabe e o operador deixa em branco. Às vezes o sistema nem grava o campo.',
        },
        { from: 'bianca', text: 'Em banco de dados, "em branco" e "não gravado" são coisas diferentes. Conta os dois separados.' },
      ],
      task: "Em raw_scale_tickets, mostre numa linha: quantos tickets têm contract_number NULL e quantos têm contract_number em branco (só espaços ou vazio, '').",
      lesson: {
        title: 'NULL, texto vazio e FILTER',
        body: "NULL é ausência de valor; '' é um texto que existe e está vazio. TRIM tira espaços das pontas, então TRIM(x) = '' pega vazios e só-espaços, mas nunca NULL (NULL = '' não é verdadeiro). COUNT(*) FILTER (WHERE …) conta só as linhas que passam na condição, várias contagens numa consulta só.",
        example: "SELECT COUNT(*) FILTER (WHERE city IS NULL) AS sem_cidade,\n       COUNT(*) FILTER (WHERE TRIM(city) = '') AS cidade_em_branco\nFROM customers;",
      },
      solution:
        "SELECT COUNT(*) FILTER (WHERE contract_number IS NULL) AS nulos, COUNT(*) FILTER (WHERE TRIM(contract_number) = '') AS em_branco FROM raw_scale_tickets",
      check: {},
      hints: [
        'Duas contagens com FILTER na mesma consulta.',
        "Uma com WHERE contract_number IS NULL, a outra com WHERE TRIM(contract_number) = ''.",
        "SELECT COUNT(*) FILTER (WHERE contract_number IS NULL) AS nulos, COUNT(*) FILTER (WHERE TRIM(contract_number) = '') AS em_branco FROM raw_scale_tickets;",
      ],
      xp: 125,
      clue: {
        title: 'Dois tipos de nada',
        body: '76 pesagens sem contrato gravado e 52 com o campo em branco. Juntas, são 128 cargas que hoje ninguém sabe a quem pertencem.',
      },
    },
    {
      id: 's1-spellings',
      title: 'Seis jeitos de escrever soja',
      concepts: ['UPPER', 'TRIM', 'GROUP BY expressão'],
      briefing: [
        { from: 'bianca', text: 'O relatório da diretoria é por produto: soja, milho, trigo. Quero saber quantas grafias diferentes existem para cada um nos contratos.' },
        { from: 'valdir', text: 'Cada filial digita de um jeito. Eu avisei que isso ia dar problema.' },
      ],
      task: 'Em raw_contracts, agrupe a commodity em maiúsculas e sem espaços nas pontas. Para cada grupo, mostre o nome normalizado, quantas grafias originais diferentes caíram nele e quantos contratos ele tem.',
      lesson: {
        title: 'Normalizando para agrupar',
        body: 'UPPER deixa tudo em maiúsculas, LOWER em minúsculas e TRIM tira os espaços das pontas. Agrupar por uma expressão normalizada junta grafias que só diferem nisso. COUNT(DISTINCT coluna_original) mostra quantas grafias cada grupo absorveu.',
        example: 'SELECT UPPER(TRIM(city)) AS cidade, COUNT(DISTINCT city) AS grafias\nFROM customers\nGROUP BY UPPER(TRIM(city));',
      },
      solution:
        'SELECT UPPER(TRIM(commodity)) AS produto, COUNT(DISTINCT commodity) AS grafias, COUNT(*) AS contratos FROM raw_contracts GROUP BY UPPER(TRIM(commodity))',
      check: {},
      hints: [
        'O nome normalizado é UPPER(TRIM(commodity)). Agrupe por essa mesma expressão.',
        'As outras colunas são COUNT(DISTINCT commodity) e COUNT(*).',
        'SELECT UPPER(TRIM(commodity)) AS produto, COUNT(DISTINCT commodity) AS grafias, COUNT(*) AS contratos FROM raw_contracts GROUP BY UPPER(TRIM(commodity));',
      ],
      xp: 125,
      clue: {
        title: 'Metade resolvida',
        body: 'Maiúsculas e espaços juntam quase tudo, mas sobram "SOJA EM GRÃO" e "MILHO GRÃO" como se fossem produtos diferentes. Isso não se resolve com uma função: vai precisar de uma regra.',
      },
    },
    {
      id: 's1-twins',
      title: 'Mesmo documento, dois cadastros',
      concepts: ['regexp_replace', 'HAVING'],
      briefing: [
        { from: 'sonia', text: 'No financeiro, a gente paga por CPF ou CNPJ. No cadastro de produtores, parece que tem gente duas vezes, com códigos diferentes.' },
        {
          from: 'bianca',
          text: 'O documento está digitado de vários jeitos: com ponto, com traço, sem nada. Tira tudo que não é dígito e aí compara.',
        },
      ],
      task: 'Em raw_producers, agrupe pelo documento só com os dígitos. Liste os documentos que aparecem mais de uma vez, com a quantidade de cadastros e o menor e o maior producer_code de cada um.',
      lesson: {
        title: 'Expressões regulares para limpar',
        body: "regexp_replace(texto, padrão, substituto, 'g') troca tudo que casa com o padrão. \\D significa \"qualquer coisa que não é dígito\", e o 'g' aplica em todas as ocorrências, não só na primeira. Depois de limpo, o valor pode ser agrupado e comparado.",
        example: "SELECT regexp_replace('(16) 99123-4567', '\\D', '', 'g');\n-- 16991234567",
      },
      solution:
        "SELECT regexp_replace(document, '\\D', '', 'g') AS documento, COUNT(*) AS cadastros, MIN(producer_code), MAX(producer_code) FROM raw_producers GROUP BY regexp_replace(document, '\\D', '', 'g') HAVING COUNT(*) > 1",
      check: {},
      hints: [
        "O documento limpo é regexp_replace(document, '\\D', '', 'g'). Agrupe por ele.",
        'Filtre os grupos com HAVING COUNT(*) > 1 e use MIN e MAX em producer_code.',
        "SELECT regexp_replace(document, '\\D', '', 'g') AS documento, COUNT(*) AS cadastros, MIN(producer_code), MAX(producer_code) FROM raw_producers GROUP BY regexp_replace(document, '\\D', '', 'g') HAVING COUNT(*) > 1;",
      ],
      xp: 150,
      clue: {
        title: 'Oito pessoas, dezesseis cadastros',
        body: 'Oito produtores estão cadastrados duas vezes. O segundo código é sempre recente, e os contratos estão espalhados entre os dois. Qualquer total por produtor hoje sai errado.',
      },
    },
    {
      id: 's1-dates',
      title: 'Que dia é hoje?',
      concepts: ['CASE', 'Regex com ~'],
      briefing: [
        { from: 'bianca', text: 'As datas de assinatura são texto. Antes de converter, preciso saber em quantos formatos elas vêm.' },
        { from: 'valdir', text: 'O sistema antigo gravava de um jeito, o novo de outro, e tem filial que importa planilha.' },
      ],
      task: "Classifique signed_at de raw_contracts em três formatos: 'ISO' (2026-03-04), 'BR' (04/03/2026) e 'outro'. Mostre cada formato e quantos contratos estão nele.",
      lesson: {
        title: 'CASE e o operador ~',
        body: "texto ~ 'padrão' é verdadeiro quando o texto casa com a expressão regular. ^ marca o começo, $ o fim, \\d um dígito e {4} quatro repetições. CASE WHEN … THEN … ELSE … END devolve um valor para a primeira condição verdadeira, e dá para agrupar pelo CASE.",
        example:
          "SELECT CASE WHEN phone ~ '^\\d{11}$' THEN 'celular' ELSE 'outro' END AS tipo, COUNT(*)\nFROM customers\nGROUP BY 1;",
      },
      solution: `SELECT CASE WHEN signed_at ~ ${ISO} THEN 'ISO' WHEN signed_at ~ ${BR} THEN 'BR' ELSE 'outro' END AS formato, COUNT(*) FROM raw_contracts GROUP BY 1`,
      check: {},
      hints: [
        `ISO é signed_at ~ ${ISO}; BR é signed_at ~ ${BR}.`,
        "Monte um CASE com as duas condições e ELSE 'outro', e agrupe por ele (GROUP BY 1 agrupa pela primeira coluna).",
        `SELECT CASE WHEN signed_at ~ ${ISO} THEN 'ISO' WHEN signed_at ~ ${BR} THEN 'BR' ELSE 'outro' END AS formato, COUNT(*) FROM raw_contracts GROUP BY 1;`,
      ],
      xp: 150,
      clue: {
        title: 'Três calendários',
        body: '172 datas no padrão ISO, 107 no formato brasileiro e 21 coladas, sem separador (20251014). Um CAST direto quebraria em 128 contratos.',
      },
    },
    {
      id: 's1-numbers',
      title: 'Vírgula ou ponto',
      concepts: ['Validação com regex', 'FILTER'],
      briefing: [
        { from: 'sonia', text: 'Volume e preço também vêm como texto. Tem contrato com "1.200,50", que para o banco é um número muito diferente de "1200.50".' },
        { from: 'bianca', text: 'Conta quantos volumes já estão num formato que o Postgres converte direto, e quantos não.' },
      ],
      task: 'Em raw_contracts, mostre numa linha quantos volume_tons são só dígitos com ponto decimal opcional (como 1200.50) e quantos não são.',
      lesson: {
        title: 'Validar antes de converter',
        body: "'1200.50'::numeric funciona; '1.200,50'::numeric dá erro e derruba a carga inteira. Por isso a regra é validar com regex antes de converter: ^\\d+(\\.\\d+)?$ aceita dígitos, um ponto e mais dígitos, e nada mais.",
        example: "SELECT COUNT(*) FILTER (WHERE zip ~ '^\\d{8}$') AS validos,\n       COUNT(*) FILTER (WHERE NOT zip ~ '^\\d{8}$') AS invalidos\nFROM customers;",
      },
      solution: `SELECT COUNT(*) FILTER (WHERE volume_tons ~ ${PLAIN_NUMBER}) AS validos, COUNT(*) FILTER (WHERE NOT volume_tons ~ ${PLAIN_NUMBER}) AS invalidos FROM raw_contracts`,
      check: {},
      hints: [
        `O padrão é ${PLAIN_NUMBER}.`,
        'Duas contagens com FILTER: uma com volume_tons ~ padrão, outra com NOT volume_tons ~ padrão.',
        `SELECT COUNT(*) FILTER (WHERE volume_tons ~ ${PLAIN_NUMBER}) AS validos, COUNT(*) FILTER (WHERE NOT volume_tons ~ ${PLAIN_NUMBER}) AS invalidos FROM raw_contracts;`,
      ],
      xp: 150,
      clue: {
        title: 'Mais da metade',
        body: '157 dos 300 volumes não convertem direto: separador de milhar, vírgula decimal, e até unidade escrita junto ("t"). A limpeza vai ter que entender o formato brasileiro.',
      },
    },
    {
      id: 's1-orphans',
      title: 'Cargas sem dono',
      concepts: ['NOT EXISTS', 'Normalizar chaves'],
      briefing: [
        {
          from: 'valdir',
          text: 'Quando o motorista informa o contrato, às vezes digita minúsculo, sem traço, com espaço. O sistema da balança aceita qualquer coisa.',
        },
        {
          from: 'bianca',
          text: 'Então compara de dois jeitos: com o número exato e com os dois lados normalizados (maiúsculas, só letras e dígitos). A diferença entre os dois é o que dá para salvar com limpeza.',
        },
      ],
      task: 'Para os tickets com contract_number preenchido (não nulo e não em branco), mostre numa linha: quantos não encontram contrato com o número exato, e quantos não encontram nem comparando os números normalizados (maiúsculas, só letras e dígitos).',
      lesson: {
        title: 'Chaves sujas',
        body: "Uma chave de ligação vinda de digitação raramente bate exata. Normalizar os dois lados da comparação (regexp_replace(UPPER(x), '[^A-Z0-9]', '', 'g')) recupera as que só diferem em formato. O que sobra depois disso é erro de verdade, e precisa de tratamento à parte.",
        example:
          "SELECT COUNT(*)\nFROM orders o\nWHERE NOT EXISTS (\n  SELECT 1 FROM customers c\n  WHERE UPPER(TRIM(c.email)) = UPPER(TRIM(o.email))\n);",
      },
      solution: ORPHANS,
      check: {},
      hints: [
        "Filtre WHERE TRIM(t.contract_number) <> '' (isso já descarta os NULL) e use duas contagens com FILTER (WHERE NOT EXISTS (…)).",
        `No primeiro NOT EXISTS, compare c.contract_number = t.contract_number. No segundo, compare ${NORMALIZE('c.contract_number')} = ${NORMALIZE('t.contract_number')}.`,
        `${ORPHANS};`,
      ],
      xp: 175,
      clue: {
        title: 'Recuperáveis e perdidas',
        body: '226 pesagens não acham contrato pelo número exato. Normalizando, 132 delas se encontram. As outras 94 apontam para contratos que não existem: alguém digitou um dígito errado.',
      },
    },
    {
      id: 's1-report',
      title: 'Relatório de qualidade',
      concepts: ['UNION ALL', 'Subqueries no FROM', 'Tudo junto'],
      boss: true,
      briefing: [
        {
          from: 'bianca',
          text: 'Amanhã eu apresento o diagnóstico para a diretoria. Quero uma tabela com quatro números, uma linha por checagem, com estes nomes exatos: documentos duplicados, tickets reenviados, datas fora do padrão, volumes inválidos.',
        },
        { from: 'bianca', text: 'Uma delas você ainda não olhou. Sem ajuda.' },
      ],
      task: "Numa só consulta, mostre o nome e o resultado de cada checagem: 'documentos duplicados' (documentos, só dígitos, com mais de um cadastro), 'tickets reenviados' (ticket_id que aparece mais de uma vez), 'datas fora do padrão' (signed_at que não está em ISO) e 'volumes inválidos' (volume_tons que não é número simples).",
      lesson: {
        title: 'Consultas dentro do FROM',
        body: 'Para contar grupos (e não linhas), agrupe numa subquery e conte por fora: SELECT COUNT(*) FROM (SELECT … GROUP BY … HAVING …) apelido. A subquery no FROM precisa de um apelido.',
        example: 'SELECT COUNT(*)\nFROM (\n  SELECT city FROM customers GROUP BY city HAVING COUNT(*) > 10\n) cidades_grandes;',
      },
      solution: REPORT,
      check: {},
      hints: [],
      xp: 350,
      clue: {
        title: 'Diagnóstico pronto',
        body: 'Quatro problemas medidos, com números. Inclusive um que ninguém tinha percebido: a balança manda algumas pesagens duas vezes, e quem somar direto vai contar grão que não existe.',
      },
    },
  ],
  epilogue: [
    { from: 'bianca', text: 'Bom primeiro dia. Agora a gente sabe o que tem, e o tamanho do estrago.' },
    { from: 'valdir', text: 'E eu sei o que vou cobrar das filiais.' },
    { from: 'bianca', text: 'Amanhã começa a limpeza. Nada sai da camada raw sem passar por ela.' },
  ],
}
