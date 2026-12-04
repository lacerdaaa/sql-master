import type { TableDoc } from '../../engine/types'

export const EXPECTED = `SELECT c.contract_number, date_trunc('month', f.weighed_at)::date AS mes, ROUND(SUM(f.net_kg) * c.price_per_bag / 60, 2) AS devido
FROM fact_delivery f
JOIN dim_contract c ON c.contract_sk = f.contract_sk
GROUP BY c.contract_number, date_trunc('month', f.weighed_at)::date, c.price_per_bag`

export const PAID = `SELECT c.contract_number, (date_trunc('month', d.full_date) - INTERVAL '1 month')::date AS mes, SUM(p.amount) AS pago
FROM fact_payment p
JOIN dim_contract c ON c.contract_sk = p.contract_sk
JOIN dim_date d ON d.date_sk = p.date_sk
GROUP BY c.contract_number, (date_trunc('month', d.full_date) - INTERVAL '1 month')::date`

export const RECONCILIATION = `WITH expected AS (
  ${EXPECTED.replace(/\n/g, '\n  ')}
),
paid AS (
  ${PAID.replace(/\n/g, '\n  ')}
)
SELECT
  COALESCE(e.contract_number, p.contract_number) AS contract_number,
  COALESCE(e.mes, p.mes) AS mes,
  e.devido,
  p.pago,
  COALESCE(p.pago, 0) - COALESCE(e.devido, 0) AS diferenca,
  CASE
    WHEN p.pago IS NULL THEN 'sem pagamento'
    WHEN e.devido IS NULL THEN 'pago sem entrega'
    WHEN ABS(p.pago - e.devido) <= 1 THEN 'ok'
    WHEN p.pago > e.devido THEN 'pago a mais'
    ELSE 'pago a menos'
  END AS status
FROM expected e
FULL OUTER JOIN paid p ON p.contract_number = e.contract_number AND p.mes = e.mes`

export const DUPLICATE_PAYMENTS = `SELECT a.payment_id AS primeiro, b.payment_id AS repetido, c.contract_number, b.amount
FROM fact_payment a
JOIN fact_payment b
  ON b.contract_sk = a.contract_sk
 AND b.amount = a.amount
 AND b.payment_id > a.payment_id
JOIN dim_date da ON da.date_sk = a.date_sk
JOIN dim_date db ON db.date_sk = b.date_sk
JOIN dim_contract c ON c.contract_sk = a.contract_sk
WHERE db.full_date - da.full_date BETWEEN 0 AND 5`

export const RECONCILIATION_VIEW = `CREATE VIEW vw_reconciliation AS\n${RECONCILIATION};`

export const BOARD_REPORT = `CREATE MATERIALIZED VIEW mv_board_report AS
SELECT d.year, d.month, c.commodity, SUM(f.net_kg) / 1000.0 AS toneladas, COUNT(*) AS cargas
FROM fact_delivery f
JOIN dim_date d ON d.date_sk = f.date_sk
JOIN dim_contract c ON c.contract_sk = f.contract_sk
GROUP BY d.year, d.month, c.commodity;`

export const CLOSING = `WITH r AS (
  SELECT * FROM vw_reconciliation WHERE mes < DATE '2026-07-01'
),
dup AS (
  ${DUPLICATE_PAYMENTS.replace(/\n/g, '\n  ')}
)
SELECT
  (SELECT SUM(pago) FROM r) AS pago,
  (SELECT SUM(devido) FROM r) AS devido,
  (SELECT SUM(diferenca) FROM r) AS diferenca,
  (SELECT SUM(amount) FROM dup) AS duplicados,
  (SELECT SUM(diferenca) FROM r) - (SELECT SUM(amount) FROM dup) AS restante`

export const VIEW_DOCS: TableDoc = {
  name: 'vw_reconciliation',
  description: 'View: devido x pago por contrato e mês de entrega.',
  columns: [
    { name: 'contract_number', type: 'text', description: 'Contrato' },
    { name: 'mes', type: 'date', description: 'Mês das entregas' },
    { name: 'devido', type: 'numeric', description: 'Valor devido pelas entregas' },
    { name: 'pago', type: 'numeric', description: 'Valor pago referente ao mês' },
    { name: 'diferenca', type: 'numeric', description: 'Pago menos devido' },
    { name: 'status', type: 'text', description: "'ok', 'pago a mais', 'pago a menos', 'pago sem entrega' ou 'sem pagamento'" },
  ],
}
