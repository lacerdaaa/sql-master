import { Random } from '../../engine/random'
import { insertRows, type Literal } from '../../engine/sql-builder'
import { SCHEMA_SQL } from './schema'

/**
 * Generates the raw exports of Grão Alto Trading for the 2025/26 season.
 *
 * Every table is text, and each source system has its own habits. The planted
 * problems (kept in `truth` for the tests) are what the story uncovers:
 * - producers registered twice under different codes, with the same document
 *   typed in different formats;
 * - commodity names, numbers and dates written in several formats;
 * - scale tickets with missing, blank, badly formatted or unknown contract numbers;
 * - scale tickets sent twice by the scale system;
 * - a few payments made twice by finance.
 */

export const SEED = 20260706
export const PRODUCER_COUNT = 120
export const DUPLICATE_PRODUCERS = 8
export const CONTRACT_COUNT = 300
export const RESENT_TICKETS = 45
export const DUPLICATE_PAYMENTS = 6
/** Price of a ton, from the price of a 60 kg bag. */
export const BAGS_PER_TON = 1000 / 60

type Commodity = 'soja' | 'milho' | 'trigo'

const COMMODITY_SPELLINGS: Record<Commodity, string[]> = {
  soja: ['SOJA', 'Soja', 'soja', 'SOJA ', ' Soja', 'Soja em grão'],
  milho: ['MILHO', 'Milho', 'milho ', 'MILHO GRÃO'],
  trigo: ['TRIGO', 'Trigo', 'trigo'],
}
const PRICE_RANGE: Record<Commodity, [number, number]> = { soja: [118, 142], milho: [54, 71], trigo: [79, 96] }

const PLACES: [string, string, string][] = [
  ['Sorriso', 'MT', 'Mato Grosso'],
  ['Lucas do Rio Verde', 'MT', 'Mato Grosso'],
  ['Sinop', 'MT', 'Mato Grosso'],
  ['Rio Verde', 'GO', 'Goiás'],
  ['Jataí', 'GO', 'Goiás'],
  ['Dourados', 'MS', 'Mato Grosso do Sul'],
  ['Maracaju', 'MS', 'Mato Grosso do Sul'],
  ['Cascavel', 'PR', 'Paraná'],
  ['Toledo', 'PR', 'Paraná'],
  ['Uberaba', 'MG', 'Minas Gerais'],
  ['Unaí', 'MG', 'Minas Gerais'],
  ['Ribeirão Preto', 'SP', 'São Paulo'],
]
const FIRST_NAMES = ['José', 'João', 'Antônio', 'Carlos', 'Paulo', 'Luiz', 'Marcos', 'Pedro', 'Ana', 'Maria', 'Rita', 'Cláudia', 'Sérgio', 'Valdemar', 'Ademir', 'Neusa', 'Irineu', 'Lúcia', 'Gilmar', 'Rosane']
const LAST_NAMES = ['Ferreira', 'Schmidt', 'Rossi', 'Oliveira', 'Bortolini', 'Zanella', 'Souza', 'Mendes', 'Kuhn', 'Pereira', 'Dal Molin', 'Martins', 'Vieira', 'Bertoldo', 'Rodrigues', 'Fontana', 'Barbosa', 'Weber']
const FARM_NAMES = ['Boa Vista', 'Santa Rita', 'Três Irmãos', 'Água Limpa', 'São José', 'Cerrado Verde', 'Bom Futuro', 'Primavera', 'Santa Clara', 'Rio Claro', 'Ouro Verde', 'Esperança']

const pad = (n: number, size = 2) => String(n).padStart(size, '0')

/** A day of the season as a number: days since 2025-09-01. */
function dayToDate(day: number): Date {
  return new Date(Date.UTC(2025, 8, 1 + day))
}

function iso(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

function br(d: Date): string {
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`
}

function compact(d: Date): string {
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`
}

/** 1234567.5 -> '1.234.567,50' */
function brNumber(value: number, decimals = 2): string {
  const [int, frac] = value.toFixed(decimals).split('.')
  const grouped = int!.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return frac ? `${grouped},${frac}` : grouped
}

export interface SafraWorld {
  sql: string
  truth: {
    producers: number
    contracts: number
    tickets: number
    payments: number
    duplicateDocuments: number
    ticketsWithNullContract: number
    ticketsWithBlankContract: number
    ticketsWithFormattedContract: number
    ticketsWithUnknownContract: number
    resentTickets: number
    duplicatePayments: number
    overpaid: number
    signedAtFormats: { iso: number; br: number; other: number }
    volumeNotPlainNumber: number
  }
}

export function generateSafra(seed = SEED): SafraWorld {
  const r = new Random(seed)

  // Producers ------------------------------------------------------------------
  interface Producer {
    code: string
    name: string
    digits: string
    company: boolean
    city: string | null
    state: string
    registeredAt: string
  }

  const formatDocument = (digits: string, company: boolean): string => {
    const roll = r.next()
    if (company) {
      if (roll < 0.6) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`
      return digits
    }
    if (roll < 0.55) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`
    if (roll < 0.85) return digits
    return `${digits.slice(0, 9)}-${digits.slice(9)}`
  }
  const dirtyName = (name: string): string => {
    const roll = r.next()
    if (roll < 0.2) return name.toUpperCase()
    if (roll < 0.28) return `${name} `
    if (roll < 0.33) return name.replace(' ', '  ')
    return name
  }
  const dirtyState = (uf: string, full: string): string => {
    const roll = r.next()
    if (roll < 0.75) return uf
    if (roll < 0.87) return uf.toLowerCase()
    if (roll < 0.94) return ` ${uf}`
    return full
  }

  const producers: Producer[] = []
  const documents = new Set<string>()
  for (let i = 0; i < PRODUCER_COUNT; i++) {
    const company = r.chance(0.3)
    let digits = ''
    do digits = Array.from({ length: company ? 14 : 11 }, () => r.int(0, 9)).join('')
    while (documents.has(digits))
    documents.add(digits)
    const name = company
      ? `${r.pick(['Agropecuária', 'Fazenda', 'Agrícola'])} ${r.pick(FARM_NAMES)} Ltda`
      : `${r.pick(FIRST_NAMES)} ${r.pick(LAST_NAMES)}`
    const [city, uf, full] = r.pick(PLACES)
    producers.push({
      code: `P${pad(i + 1, 4)}`,
      name,
      digits,
      company,
      city: r.chance(0.03) ? null : city,
      state: dirtyState(uf, full),
      registeredAt: iso(dayToDate(-r.int(30, 2200))),
    })
  }
  // The same people registered a second time, years later, by someone else.
  const duplicated = r.shuffle(producers).slice(0, DUPLICATE_PRODUCERS)
  const duplicates: Producer[] = duplicated.map((p, i) => ({
    ...p,
    code: `P${pad(PRODUCER_COUNT + i + 1, 4)}`,
    registeredAt: iso(dayToDate(-r.int(0, 25))),
  }))
  const allProducers = [...producers, ...duplicates]

  // Contracts ------------------------------------------------------------------
  interface Contract {
    number: string
    producer: Producer
    commodity: Commodity
    volume: number
    price: number
    signedDay: number
    status: 'ativo' | 'encerrado' | 'cancelado'
  }

  const contracts: Contract[] = []
  for (let i = 0; i < CONTRACT_COUNT; i++) {
    const roll = r.next()
    const commodity: Commodity = roll < 0.55 ? 'soja' : roll < 0.9 ? 'milho' : 'trigo'
    const [lo, hi] = PRICE_RANGE[commodity]
    // Duplicated producers sign under either of their codes.
    const base = r.pick(producers)
    const twin = duplicates.find((d) => d.digits === base.digits)
    const producer = twin && r.chance(0.5) ? twin : base
    const statusRoll = r.next()
    contracts.push({
      number: `GA-2026-${pad(i + 1, 4)}`,
      producer,
      commodity,
      volume: r.cents(50, 800),
      price: r.cents(lo, hi),
      signedDay: r.int(0, 211),
      status: statusRoll < 0.05 ? 'cancelado' : statusRoll < 0.45 ? 'encerrado' : 'ativo',
    })
  }

  let signedIso = 0
  let signedBr = 0
  let signedOther = 0
  let volumeOdd = 0
  const contractRows: Literal[][] = contracts.map((c) => {
    const signed = dayToDate(c.signedDay)
    const dateRoll = r.next()
    let signedAt: string
    if (dateRoll < 0.6) {
      signedAt = iso(signed)
      signedIso++
    } else if (dateRoll < 0.94) {
      signedAt = br(signed)
      signedBr++
    } else {
      signedAt = compact(signed)
      signedOther++
    }

    const volumeRoll = r.next()
    let volume: string
    if (volumeRoll < 0.5) volume = c.volume.toFixed(2)
    else if (volumeRoll < 0.8) volume = brNumber(c.volume)
    else if (volumeRoll < 0.95) volume = c.volume.toFixed(2).replace('.', ',').replace(/0$/, '')
    else volume = ` ${c.volume.toFixed(2)} t`
    if (!/^\d+(\.\d+)?$/.test(volume)) volumeOdd++

    const price = r.chance(0.6) ? c.price.toFixed(2) : `R$ ${brNumber(c.price)}`
    const statusSpellings = { ativo: ['ativo', 'ATIVO', 'Ativo'], encerrado: ['encerrado', 'ENCERRADO'], cancelado: ['cancelado', 'CANCELADO'] }
    return [c.number, c.producer.code, r.pick(COMMODITY_SPELLINGS[c.commodity]), volume, price, signedAt, r.pick(statusSpellings[c.status])]
  })

  // Scale tickets --------------------------------------------------------------
  interface Ticket {
    id: string
    contract: Contract
    reference: string | null
    plate: string
    commodity: string
    gross: number
    tare: number
    moisture: number
    weighedAt: Date
  }

  const mercosul = () =>
    `${String.fromCharCode(65 + r.int(0, 25))}${String.fromCharCode(65 + r.int(0, 25))}${String.fromCharCode(65 + r.int(0, 25))}${r.int(0, 9)}${String.fromCharCode(65 + r.int(0, 25))}${r.int(10, 99)}`
  const oldPlate = () =>
    `${String.fromCharCode(65 + r.int(0, 25))}${String.fromCharCode(65 + r.int(0, 25))}${String.fromCharCode(65 + r.int(0, 25))}-${r.int(1000, 9999)}`

  let nullRefs = 0
  let blankRefs = 0
  let formattedRefs = 0
  let unknownRefs = 0
  const reference = (number: string): string | null => {
    const roll = r.next()
    if (roll < 0.015) {
      nullRefs++
      return null
    }
    if (roll < 0.025) {
      blankRefs++
      return r.pick(['', ' '])
    }
    if (roll < 0.065) {
      formattedRefs++
      const n = number.slice(-4)
      return r.pick([number.toLowerCase(), `GA2026${n}`, ` ${number} `, `GA 2026 ${n}`])
    }
    if (roll < 0.085) {
      unknownRefs++
      // A digit typed wrong: points at a contract that does not exist.
      return `GA-2026-${r.int(5, 9)}${number.slice(-3)}`
    }
    return number
  }

  const tickets: Ticket[] = []
  const seasonEnd = 302 // 2026-06-30
  for (const c of contracts.filter((k) => k.status !== 'cancelado')) {
    const target = c.volume * r.cents(0.9, 1.04)
    let delivered = 0
    const fleet = Array.from({ length: r.int(2, 5) }, () => (r.chance(0.7) ? mercosul() : oldPlate()))
    const first = Math.min(c.signedDay + r.int(7, 30), seasonEnd - 10)
    while (delivered < target) {
      const net = r.int(25_000, 38_000)
      const tare = r.int(14_000, 17_500)
      const day = r.int(first, seasonEnd)
      const at = dayToDate(day)
      at.setUTCHours(r.int(6, 21), r.int(0, 59), r.int(0, 59))
      tickets.push({
        id: '',
        contract: c,
        reference: null,
        plate: r.pick(fleet),
        commodity: r.pick(COMMODITY_SPELLINGS[c.commodity]),
        gross: tare + net,
        tare,
        moisture: c.commodity === 'soja' ? r.cents(11, 16) : c.commodity === 'milho' ? r.cents(12, 18) : r.cents(10, 14),
        weighedAt: at,
      })
      delivered += net / 1000
    }
  }
  tickets.sort((a, b) => a.weighedAt.getTime() - b.weighedAt.getTime())
  tickets.forEach((t, i) => {
    t.id = `T${pad(i + 1, 6)}`
    t.reference = reference(t.contract.number)
  })

  const kg = (value: number): string => {
    const roll = r.next()
    if (roll < 0.7) return String(value)
    if (roll < 0.9) return brNumber(value, 0)
    return `${value} kg`
  }
  const weighedText = (d: Date): string => {
    const hh = pad(d.getUTCHours())
    const mi = pad(d.getUTCMinutes())
    const roll = r.next()
    if (roll < 0.7) return `${iso(d)} ${hh}:${mi}:${pad(d.getUTCSeconds())}`
    if (roll < 0.95) return `${br(d)} ${hh}:${mi}`
    return `${br(d)} ${hh}h${mi}`
  }
  const loadedText = (d: Date): string => {
    const next = new Date(d)
    next.setUTCDate(next.getUTCDate() + 1)
    return `${iso(next)} 02:${pad(r.int(0, 30))}:${pad(r.int(0, 59))}`
  }

  const ticketRows: Literal[][] = tickets.map((t) => [
    t.id,
    t.reference,
    t.plate,
    t.commodity,
    kg(t.gross),
    kg(t.tare),
    r.chance(0.65) ? t.moisture.toFixed(1) : t.moisture.toFixed(1).replace('.', ','),
    weighedText(t.weighedAt),
    loadedText(t.weighedAt),
  ])
  // The scale system resends some tickets: exact copies of rows already sent.
  const resent = r.shuffle(ticketRows.map((_, i) => i)).slice(0, RESENT_TICKETS)
  for (const i of resent) ticketRows.push([...ticketRows[i]!])

  // Payments -------------------------------------------------------------------
  // Finance pays each contract once a month for the net weight weighed that month.
  interface Payment {
    contract: Contract
    amount: number
    paidAt: Date
  }
  const payments: Payment[] = []
  const byContractMonth = new Map<string, { contract: Contract; netKg: number; month: Date }>()
  for (const t of tickets) {
    const key = `${t.contract.number}|${t.weighedAt.getUTCFullYear()}-${t.weighedAt.getUTCMonth()}`
    const entry = byContractMonth.get(key) ?? {
      contract: t.contract,
      netKg: 0,
      month: new Date(Date.UTC(t.weighedAt.getUTCFullYear(), t.weighedAt.getUTCMonth(), 1)),
    }
    entry.netKg += t.gross - t.tare
    byContractMonth.set(key, entry)
  }
  for (const { contract, netKg, month } of byContractMonth.values()) {
    const paidAt = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, r.int(5, 15)))
    if (paidAt.getTime() > Date.UTC(2026, 6, 3)) continue // June deliveries are paid after the story starts
    payments.push({ contract, amount: Math.round((netKg / 1000) * contract.price * BAGS_PER_TON * 100) / 100, paidAt })
  }
  // A handful of payments went out twice, a few days apart.
  const twice = r.shuffle(payments).slice(0, DUPLICATE_PAYMENTS)
  for (const p of twice) {
    const again = new Date(p.paidAt)
    again.setUTCDate(again.getUTCDate() + r.int(1, 3))
    payments.push({ ...p, paidAt: again })
  }
  payments.sort((a, b) => a.paidAt.getTime() - b.paidAt.getTime())
  const paymentRows: Literal[][] = payments.map((p, i) => [
    `PG${pad(i + 1, 5)}`,
    r.chance(0.9) ? p.contract.number : p.contract.number.replace(/-/g, ''),
    r.chance(0.55) ? p.amount.toFixed(2) : `R$ ${brNumber(p.amount)}`,
    r.chance(0.7) ? br(p.paidAt) : iso(p.paidAt),
    r.pick(['TED', 'PIX', 'TED', 'boleto']),
  ])

  const producerRows: Literal[][] = allProducers.map((p) => [
    p.code,
    dirtyName(p.name),
    formatDocument(p.digits, p.company),
    p.city,
    p.state,
    p.registeredAt,
  ])

  const sql = [
    SCHEMA_SQL,
    insertRows('raw_producers', ['producer_code', 'name', 'document', 'city', 'state', 'registered_at'], producerRows),
    insertRows(
      'raw_contracts',
      ['contract_number', 'producer_code', 'commodity', 'volume_tons', 'price_per_bag', 'signed_at', 'status'],
      contractRows,
    ),
    insertRows(
      'raw_scale_tickets',
      ['ticket_id', 'contract_number', 'plate', 'commodity', 'gross_kg', 'tare_kg', 'moisture_pct', 'weighed_at', 'loaded_at'],
      ticketRows,
    ),
    insertRows('raw_payments', ['payment_id', 'contract_number', 'amount', 'paid_at', 'method'], paymentRows),
    'ANALYZE;',
  ].join('\n\n')

  return {
    sql,
    truth: {
      producers: allProducers.length,
      contracts: contracts.length,
      tickets: ticketRows.length,
      payments: payments.length,
      duplicateDocuments: DUPLICATE_PRODUCERS,
      ticketsWithNullContract: nullRefs,
      ticketsWithBlankContract: blankRefs,
      ticketsWithFormattedContract: formattedRefs,
      ticketsWithUnknownContract: unknownRefs,
      resentTickets: RESENT_TICKETS,
      duplicatePayments: DUPLICATE_PAYMENTS,
      overpaid: Math.round(twice.reduce((s, p) => s + p.amount, 0) * 100) / 100,
      signedAtFormats: { iso: signedIso, br: signedBr, other: signedOther },
      volumeNotPlainNumber: volumeOdd,
    },
  }
}
