import type { Chapter } from '../../engine/types'
import {
  commodity,
  contractKey,
  describeTable,
  parseBrNumber,
  parseDate,
  STG_CONTRACTS,
  STG_PAYMENTS,
  STG_PRODUCERS,
  STG_SCALE_TICKETS,
} from './cleaning'

const CONTRACTS_CHECK = describeTable(
  'stg_contracts',
  "COUNT(*), SUM(volume_tons), SUM(price_per_bag), MIN(signed_at), MAX(signed_at), string_agg(DISTINCT commodity, ',' ORDER BY commodity), string_agg(DISTINCT status, ',' ORDER BY status), COUNT(*) FILTER (WHERE signed_at IS NULL OR commodity IS NULL OR volume_tons IS NULL)",
)
const PRODUCERS_CHECK = describeTable(
  'stg_producers',
  "COUNT(*), md5(string_agg(name, '|' ORDER BY producer_code)), COUNT(DISTINCT document), string_agg(DISTINCT document_type, ',' ORDER BY document_type), string_agg(DISTINCT state, ',' ORDER BY state), COUNT(city), MIN(registered_at)",
)
const TICKETS_CHECK = describeTable(
  'stg_scale_tickets',
  "COUNT(*), COUNT(contract_number), COUNT(DISTINCT contract_number), SUM(net_kg), SUM(moisture_pct), MIN(weighed_at), MAX(weighed_at), COUNT(weighed_at), MAX(loaded_at), string_agg(DISTINCT commodity, ',' ORDER BY commodity)",
)
const PAYMENTS_CHECK = describeTable(
  'stg_payments',
  'COUNT(*), COUNT(contract_number), COUNT(DISTINCT contract_number), SUM(amount), MIN(paid_at), MAX(paid_at), COUNT(DISTINCT method)',
)

export const CHAPTER_2: Chapter = {
  id: 'safra-2',
  number: 2,
  title: 'Limpeza',
  synopsis:
    'Terça, 7 de julho. O diagnóstico está feito. Agora cada problema vira uma regra, e as regras viram a camada de staging: tabelas com tipos de verdade, de onde o data warehouse vai beber.',
  missions: [
    {
      id: 's2-dates',
      title: 'Um calendário só',
      concepts: ['to_date', 'CASE'],
      briefing: [
        { from: 'bianca', text: 'Ontem você contou três formatos de data nos contratos. Hoje elas viram date de verdade, todas.' },
        { from: 'bianca', text: 'Uma regra por formato, dentro de um CASE. Se aparecer um formato novo, ele vira NULL e a gente vê.' },
      ],
      task: "Para cada contrato, mostre contract_number e signed_at convertido para date, entendendo os três formatos: 2026-03-04, 04/03/2026 e 20260304.",
      lesson: {
        title: 'to_date com máscara',
        body: "to_date(texto, 'máscara') converte texto em data usando a máscara para ler: YYYY ano, MM mês, DD dia. Cada formato pede a sua máscara, por isso a conversão fica num CASE que testa o formato com regex antes. Um CASE sem ELSE devolve NULL quando nada casa: é melhor um NULL visível do que uma data errada.",
        example: "SELECT to_date('04/03/2026', 'DD/MM/YYYY'), to_date('20260304', 'YYYYMMDD');",
      },
      solution: `SELECT contract_number, ${parseDate('signed_at')} AS signed_at FROM raw_contracts`,
      check: {},
      hints: [
        "Três WHEN, um por formato: signed_at ~ '^\\d{4}-\\d{2}-\\d{2}$', signed_at ~ '^\\d{2}/\\d{2}/\\d{4}$' e signed_at ~ '^\\d{8}$'.",
        "As máscaras são 'YYYY-MM-DD', 'DD/MM/YYYY' e 'YYYYMMDD'.",
        `SELECT contract_number, ${parseDate('signed_at')} AS signed_at FROM raw_contracts;`,
      ],
      xp: 125,
      clue: {
        title: 'Trezentas datas',
        body: 'Nenhuma data ficou de fora. Os contratos da safra foram assinados entre 2 de setembro de 2025 e 31 de março de 2026.',
      },
    },
    {
      id: 's2-numbers',
      title: 'Número brasileiro',
      concepts: ['regexp_replace', 'replace', '::numeric'],
      briefing: [
        { from: 'sonia', text: 'Volume e preço: "1.200,50", "1200.50", "R$ 132,40", "541,77", "458.07 t". Todos são números. O banco precisa enxergar isso.' },
        {
          from: 'bianca',
          text: 'Regra: tira tudo que não é dígito, ponto ou vírgula. Se sobrou vírgula, o formato é brasileiro: some com os pontos e troca a vírgula por ponto.',
        },
      ],
      task: 'Para cada contrato, mostre contract_number, volume_tons e price_per_bag convertidos para numeric, entendendo os formatos brasileiro e internacional.',
      lesson: {
        title: 'Convertendo número brasileiro',
        body: "regexp_replace(x, '[^0-9.,]', '', 'g') remove letras, espaços e símbolos. Depois, se o texto tem vírgula, replace(replace(x, '.', ''), ',', '.') tira o separador de milhar e troca a vírgula decimal por ponto. Só então ::numeric funciona. A mesma regra vale para preço e volume: vale a pena escrever uma vez e reaproveitar.",
        example: "SELECT replace(replace('1.234,56', '.', ''), ',', '.')::numeric;\n-- 1234.56",
      },
      solution: `SELECT contract_number, ${parseBrNumber('volume_tons')} AS volume_tons, ${parseBrNumber('price_per_bag')} AS price_per_bag FROM raw_contracts`,
      check: {},
      hints: [
        "Comece limpando: regexp_replace(volume_tons, '[^0-9.,]', '', 'g').",
        "Use um CASE: se o texto limpo LIKE '%,%', aplique replace(replace(…, '.', ''), ',', '.'); senão, use o texto limpo. Converta o CASE inteiro com ::numeric.",
        `SELECT contract_number, ${parseBrNumber('volume_tons')} AS volume_tons, ${parseBrNumber('price_per_bag')} AS price_per_bag FROM raw_contracts;`,
      ],
      xp: 150,
      clue: {
        title: 'Cento e vinte e sete mil toneladas',
        body: 'Com os números entendidos, a safra contratada soma 127.808 toneladas. Ontem, essa soma nem rodava.',
      },
    },
    {
      id: 's2-rules',
      title: 'Regras de negócio',
      concepts: ['CASE com LIKE', 'LOWER'],
      briefing: [
        { from: 'valdir', text: '"Soja em grão" é soja. "Milho grão" é milho. Não existe produto diferente.' },
        { from: 'bianca', text: 'Então isso vira regra escrita: tem SOJA no nome, é SOJA. E o status, tudo minúsculo e sem espaço.' },
      ],
      task: "Para cada contrato, mostre contract_number, a commodity padronizada ('SOJA', 'MILHO' ou 'TRIGO', conforme o nome contém essa palavra, sem diferenciar maiúsculas) e o status em minúsculas sem espaços nas pontas.",
      lesson: {
        title: 'Regras explícitas',
        body: 'Limpeza boa é limpeza que dá para ler. Um CASE com uma linha por regra (WHEN UPPER(x) LIKE \'%SOJA%\' THEN \'SOJA\') documenta a decisão de negócio no próprio SQL. Se um valor novo não casar com nenhuma regra, o CASE devolve NULL, e isso é um alerta, não um erro escondido.',
        example: "SELECT CASE WHEN UPPER(category) LIKE '%BEBIDA%' THEN 'BEBIDAS' ELSE 'OUTROS' END\nFROM products;",
      },
      solution: `SELECT contract_number, ${commodity('commodity')} AS commodity, LOWER(TRIM(status)) AS status FROM raw_contracts`,
      check: {},
      hints: [
        "Um CASE com três WHEN: UPPER(commodity) LIKE '%SOJA%' THEN 'SOJA', e o mesmo para MILHO e TRIGO.",
        'O status é LOWER(TRIM(status)).',
        `SELECT contract_number, ${commodity('commodity')} AS commodity, LOWER(TRIM(status)) AS status FROM raw_contracts;`,
      ],
      xp: 150,
      clue: {
        title: 'Três produtos, três status',
        body: 'Treze grafias viraram três produtos: 163 contratos de soja, 111 de milho e 26 de trigo. E só três status: ativo, encerrado e cancelado.',
      },
    },
    {
      id: 's2-stg-contracts',
      title: 'A primeira tabela limpa',
      concepts: ['CREATE TABLE … AS', 'Staging'],
      briefing: [
        {
          from: 'bianca',
          text: 'Agora junta tudo numa tabela: stg_contracts. A camada raw nunca é alterada; a staging é onde os dados chegam limpos e tipados.',
        },
        { from: 'bianca', text: 'Mesmas colunas da raw, na mesma ordem, cada uma com o tipo certo.' },
      ],
      task: 'Crie stg_contracts a partir de raw_contracts, com as colunas nesta ordem: contract_number (texto), producer_code (texto), commodity (padronizada), volume_tons (numeric), price_per_bag (numeric), signed_at (date) e status (minúsculo, sem espaços).',
      lesson: {
        title: 'CREATE TABLE … AS',
        body: 'CREATE TABLE nova AS SELECT … cria a tabela e já a preenche com o resultado da consulta. Os nomes das colunas vêm dos apelidos (AS) e os tipos vêm das expressões: um ::numeric gera coluna numeric, um to_date gera date. Em ETL, a camada raw guarda o que chegou, intocado; a staging guarda o mesmo conteúdo limpo e tipado.',
        example: "CREATE TABLE stg_customers AS\nSELECT id, INITCAP(TRIM(name)) AS name, created_at::date AS created_at\nFROM raw_customers;",
      },
      solution: STG_CONTRACTS,
      verify: CONTRACTS_CHECK,
      check: {},
      hints: [
        'É CREATE TABLE stg_contracts AS seguido de um SELECT com as sete colunas, cada uma com AS e o nome da coluna.',
        'Reaproveite as expressões das três missões anteriores: a regra de commodity, as conversões de número e a de data.',
        STG_CONTRACTS,
      ],
      xp: 200,
      clue: {
        title: 'stg_contracts',
        body: 'Trezentos contratos, sete colunas tipadas, nenhum valor perdido na conversão. A primeira tabela da empresa em que dá para confiar.',
      },
    },
    {
      id: 's2-stg-producers',
      title: 'Cadastro apresentável',
      concepts: ['INITCAP', 'Tipo derivado', 'Mapear valores'],
      briefing: [
        { from: 'sonia', text: 'No cadastro, quero nome legível, documento só com dígitos e saber se é CPF ou CNPJ.' },
        {
          from: 'valdir',
          text: 'E o estado: tem gente que escreve "mt", tem gente que escreve "Mato Grosso". Tudo vira sigla.',
        },
      ],
      task: "Crie stg_producers com: producer_code; name com espaços extras removidos e em formato título (INITCAP); document só com dígitos; document_type ('CPF' para 11 dígitos, 'CNPJ' para 14); city; state como sigla de duas letras maiúsculas (convertendo os nomes por extenso: Mato Grosso, Mato Grosso do Sul, Goiás, Paraná, Minas Gerais e São Paulo); e registered_at como date.",
      lesson: {
        title: 'Deixando o cadastro legível',
        body: "regexp_replace(TRIM(x), '\\s+', ' ', 'g') troca qualquer sequência de espaços por um só. INITCAP coloca a primeira letra de cada palavra em maiúscula. Um CASE coluna WHEN 'valor' THEN 'novo' … mapeia valores conhecidos, e o ELSE cuida do resto. Colunas novas, como document_type, também podem nascer de regras.",
        example:
          "SELECT INITCAP(regexp_replace(TRIM('  JOSÉ   da SILVA '), '\\s+', ' ', 'g'));\n-- José Da Silva",
      },
      solution: STG_PRODUCERS,
      verify: PRODUCERS_CHECK,
      check: {},
      hints: [
        "name: INITCAP(regexp_replace(TRIM(name), '\\s+', ' ', 'g')). document: regexp_replace(document, '\\D', '', 'g'). document_type: um CASE pelo LENGTH do documento limpo.",
        "state: CASE TRIM(state) WHEN 'Mato Grosso' THEN 'MT' … ELSE UPPER(TRIM(state)) END.",
        STG_PRODUCERS,
      ],
      xp: 200,
      clue: {
        title: 'Seis estados',
        body: 'O cadastro agora tem só seis siglas: GO, MG, MS, MT, PR e SP. São 87 produtores com CPF e 41 com CNPJ, contando os oito que continuam cadastrados duas vezes. Esses ficam para outro dia.',
      },
    },
    {
      id: 's2-keys',
      title: 'A chave canônica',
      concepts: ['Normalizar e reformatar'],
      briefing: [
        {
          from: 'bianca',
          text: 'O número do contrato é a ligação entre balança, contratos e financeiro. Ele precisa ter um formato só: GA-2026-0012.',
        },
        {
          from: 'bianca',
          text: 'Normaliza (maiúsculas, só letras e dígitos). Se sobrou algo no formato GA2026 mais quatro dígitos, remonta com os traços. Se não, NULL.',
        },
      ],
      task: "Para cada ticket de raw_scale_tickets, mostre ticket_id e o contrato na forma canônica 'GA-2026-0000': normalize, verifique se ficou no formato GA2026 seguido de 4 dígitos e remonte com traços; nos outros casos, NULL.",
      lesson: {
        title: 'Chave canônica',
        body: "Normalizar serve para comparar; a chave canônica serve para guardar. Depois de normalizar com regexp_replace(UPPER(x), '[^A-Z0-9]', '', 'g'), confira o formato esperado com ~ e remonte com || e RIGHT. Tudo o que não se encaixa vira NULL de propósito: em branco e lixo não podem virar chave.",
        example: "SELECT 'BR-' || RIGHT('BR0001234', 7);\n-- BR-0001234",
      },
      solution: `SELECT ticket_id, ${contractKey('contract_number')} AS contract_number FROM raw_scale_tickets`,
      check: {},
      hints: [
        "O normalizado é regexp_replace(UPPER(contract_number), '[^A-Z0-9]', '', 'g'). O formato esperado é ~ '^GA2026\\d{4}$'.",
        "Num CASE: WHEN normalizado ~ '^GA2026\\d{4}$' THEN 'GA-2026-' || RIGHT(normalizado, 4). Sem ELSE, o resto vira NULL.",
        `SELECT ticket_id, ${contractKey('contract_number')} AS contract_number FROM raw_scale_tickets;`,
      ],
      xp: 175,
      clue: {
        title: 'Quase todas com dono',
        body: '3.808 pesagens agora apontam para um contrato que existe. 128 ficaram sem chave (vazias desde a origem) e 94 têm uma chave bem formada que não existe: dígito errado na digitação.',
      },
    },
    {
      id: 's2-stg-tickets',
      title: 'A balança, limpa',
      concepts: ['to_timestamp', 'Colunas calculadas'],
      briefing: [
        {
          from: 'valdir',
          text: 'Da balança, o que importa é o peso líquido: bruto menos tara. E o horário certo da pesagem, que vem em três formatos.',
        },
        { from: 'bianca', text: 'Uma tabela, stg_scale_tickets. Pode manter as linhas reenviadas: deduplicar é trabalho de outro capítulo.' },
      ],
      task: "Crie stg_scale_tickets com, nesta ordem: ticket_id; contract_number na forma canônica; plate; commodity padronizada; net_kg (bruto menos tara, como integer, entendendo 45230, 45.230 e 45230 kg); moisture_pct como numeric; weighed_at como timestamp (formatos 2025-10-02 14:20:00, 02/10/2025 14:20 e 02/10/2025 14h20); e loaded_at como timestamp.",
      lesson: {
        title: 'to_timestamp e colunas calculadas',
        body: "to_timestamp(texto, 'DD/MM/YYYY HH24:MI') lê data e hora com máscara; texto fixo vai entre aspas duplas dentro da máscara, como em 'HH24\"h\"MI'. O resultado tem fuso horário: ::timestamp converte para timestamp sem fuso. Uma coluna nova pode ser calculada de outras na própria criação, como peso bruto menos tara.",
        example: "SELECT to_timestamp('02/10/2025 14h20', 'DD/MM/YYYY HH24\"h\"MI')::timestamp;",
      },
      solution: STG_SCALE_TICKETS,
      verify: TICKETS_CHECK,
      check: {},
      hints: [
        "Pesos: regexp_replace(gross_kg, '\\D', '', 'g')::integer menos o mesmo para tare_kg. Umidade: replace(moisture_pct, ',', '.')::numeric.",
        "weighed_at: um CASE com três WHEN; o formato ISO aceita ::timestamp direto, os outros dois usam to_timestamp(…, 'DD/MM/YYYY HH24:MI') e to_timestamp(…, 'DD/MM/YYYY HH24\"h\"MI'), ambos com ::timestamp.",
        STG_SCALE_TICKETS,
      ],
      xp: 225,
      clue: {
        title: 'Peso de verdade',
        body: 'Todas as pesagens com peso líquido e horário. Somando tudo, saíram 126.690 toneladas da balança. Com as reenviadas, esse número ainda está inflado.',
      },
    },
    {
      id: 's2-stg-payments',
      title: 'O financeiro, limpo',
      concepts: ['Tudo junto'],
      boss: true,
      briefing: [
        { from: 'sonia', text: 'Falta o meu sistema. Valor em reais escrito de dois jeitos, data de dois jeitos, contrato às vezes sem traço.' },
        { from: 'bianca', text: 'Você já sabe todas as regras. Sem ajuda.' },
      ],
      task: 'Crie stg_payments com, nesta ordem: payment_id; contract_number na forma canônica; amount como numeric (formatos brasileiro e internacional, com ou sem R$); paid_at como date; e method.',
      lesson: {
        title: 'Reaproveitando regras',
        body: 'Numa camada de staging, as mesmas regras aparecem em várias tabelas: data, número, chave. Escrever cada regra do mesmo jeito em todos os lugares é o que garante que, no fim, os dados das fontes se encaixem.',
        example: 'CREATE TABLE stg_orders AS\nSELECT id, regra_da_chave AS customer_key, regra_do_numero AS total, regra_da_data AS ordered_at\nFROM raw_orders;',
      },
      solution: STG_PAYMENTS,
      verify: PAYMENTS_CHECK,
      check: {},
      hints: [],
      xp: 400,
      clue: {
        title: 'Staging completa',
        body: 'Quatro tabelas limpas: produtores, contratos, pesagens e pagamentos. O financeiro registra R$ 164,26 milhões pagos na safra. Ainda não dá para dizer se esse número está certo.',
      },
    },
  ],
  epilogue: [
    { from: 'bianca', text: 'A camada de staging está de pé. Tudo tipado, tudo com as mesmas regras.' },
    { from: 'sonia', text: 'Agora consigo somar o que eu paguei. Só não sei ainda se paguei o que devia.' },
    { from: 'bianca', text: 'Para isso, primeiro a gente desenha o data warehouse. Amanhã: modelagem.' },
  ],
}
