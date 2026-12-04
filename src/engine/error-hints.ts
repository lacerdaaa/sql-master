import type { QueryError } from './types'

/** Plain-language explanation for the most common Postgres errors, keyed by SQLSTATE. */
const BY_CODE: Record<string, string> = {
  '42601': 'Erro de sintaxe: alguma palavra está escrita errado, fora de ordem, ou falta uma vírgula ou aspas.',
  '42703': 'Essa coluna não existe nessa tabela. Confira o nome exato no explorador de tabelas.',
  '42P01': 'Essa tabela não existe. Confira o nome exato no explorador de tabelas.',
  '42883': 'A função ou operador não aceita esses tipos. Comparando texto com número? Textos e datas vão entre aspas simples.',
  '22P02': 'Um valor está num formato que o Postgres não entende para esse tipo, como texto onde se espera um número.',
  '22007': 'Data em formato inválido. Use aspas simples e o formato AAAA-MM-DD.',
  '22008': 'Data fora do intervalo válido. Confira dia e mês.',
  '42702': 'Coluna ambígua: ela existe em mais de uma tabela da consulta. Prefixe com o nome da tabela, como t.id.',
  '42803': 'Toda coluna no SELECT precisa estar no GROUP BY ou dentro de uma agregação (COUNT, SUM...).',
  '42804': 'Os tipos não combinam. Talvez falte converter um valor ou colocar aspas.',
  '42P10': 'A coluna do ORDER BY precisa aparecer no SELECT quando você usa DISTINCT.',
}

export function explainError(error: QueryError): string | null {
  if (error.code && BY_CODE[error.code]) return BY_CODE[error.code]!
  return null
}
