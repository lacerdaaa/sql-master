import { Random } from '../../engine/random'
import { insertRows, type Literal } from '../../engine/sql-builder'
import { SCHEMA_SQL } from './schema'

/**
 * Generates the Banco Jacarandá database for November 2026.
 *
 * Planted scheme (what the campaign uncovers, chapter by chapter):
 * - Every night an insider in support opens a victim account in the back office
 *   and, minutes later, a PIX just under the R$ 5,000 alert leaves that account.
 * - Those PIX have no device (they never came from the app) and a back-office
 *   style description ("ajuste operacional").
 * - They land on six mule accounts opened at the start of the month, all
 *   operated from the same phone, which forward the money to two intermediate
 *   accounts and from there to a final account owned by a relative of the insider.
 * - Each hop keeps a fixed cut: mules forward 95%, intermediates forward 97%.
 * - The insider raised the PIX limit of every mule and intermediate account
 *   minutes after it was opened.
 */

export const SEED = 20261130
export const FRAUD_LIMIT = 5000
export const FRAUD_BAND = { min: 4800, max: 4999.99 }
export const FRAUD_NIGHTS_TOTAL = 40
export const FRAUDS_ON_LAST_DAY = 4
export const MULE_COUNT = 6
export const LEGIT_IN_BAND = 8
export const INSIDER_EMPLOYEE_ID = 3
const LAST_DAY = 29

const FIRST_NAMES = [
  'Ana', 'Bruno', 'Carla', 'Daniel', 'Eduarda', 'Fábio', 'Gabriela', 'Heitor', 'Isabela', 'João',
  'Karina', 'Lucas', 'Mariana', 'Nicolas', 'Olívia', 'Paulo', 'Quésia', 'Renan', 'Sofia', 'Tiago',
  'Úrsula', 'Vitor', 'Wesley', 'Yasmin', 'Alice', 'Bernardo', 'Cecília', 'Davi', 'Elisa', 'Francisco',
  'Giovana', 'Henrique', 'Igor', 'Júlia', 'Leonardo', 'Manuela', 'Otávio', 'Pietra', 'Rafaela', 'Samuel',
  'Valentina', 'Arthur', 'Laura', 'Miguel', 'Helena', 'Pedro', 'Luiza', 'Gustavo', 'Lívia', 'Matheus',
]
const LAST_NAMES = [
  'Silva', 'Santos', 'Oliveira', 'Souza', 'Rodrigues', 'Ferreira', 'Alves', 'Pereira', 'Lima', 'Gomes',
  'Costa', 'Ribeiro', 'Martins', 'Carvalho', 'Almeida', 'Lopes', 'Soares', 'Fernandes', 'Vieira', 'Barbosa',
  'Rocha', 'Dias', 'Nascimento', 'Andrade', 'Moreira', 'Nunes', 'Marques', 'Machado', 'Mendes', 'Freitas',
  'Cardoso', 'Ramos', 'Gonçalves', 'Santana', 'Teixeira', 'Moura', 'Campos', 'Pinto', 'Araújo', 'Batista',
]
const CITIES: [string, string][] = [
  ['Ribeirão Preto', 'SP'], ['Campinas', 'SP'], ['São Paulo', 'SP'], ['Sertãozinho', 'SP'], ['Franca', 'SP'],
  ['Araraquara', 'SP'], ['São Carlos', 'SP'], ['Belo Horizonte', 'MG'], ['Uberlândia', 'MG'], ['Curitiba', 'PR'],
  ['Londrina', 'PR'], ['Goiânia', 'GO'], ['Rio de Janeiro', 'RJ'], ['Florianópolis', 'SC'], ['Salvador', 'BA'],
]
const MERCHANTS: [string, string][] = [
  ['Padaria Pão Dourado', 'padaria'], ['Supermercado Bom Preço', 'mercado'], ['Mercado Xavier', 'mercado'],
  ['Posto Estrela', 'combustível'], ['Posto Rota 330', 'combustível'], ['Farmácia Vida', 'farmácia'],
  ['Drogaria Central', 'farmácia'], ['Café Grão Fino', 'restaurante'], ['Cantina da Nona', 'restaurante'],
  ['Sushi Kaiten', 'restaurante'], ['Burger Brasa', 'restaurante'], ['Açaí da Praça', 'restaurante'],
  ['Livraria Página', 'varejo'], ['Loja Moda Viva', 'vestuário'], ['Calçados Passo Certo', 'vestuário'],
  ['Eletro Mais', 'eletrônicos'], ['Tech Point', 'eletrônicos'], ['Pet Feliz', 'pet'], ['Cine Aurora', 'lazer'],
  ['Academia Movimento', 'saúde'], ['Clínica Sorriso', 'saúde'], ['Ótica Visão', 'saúde'],
  ['Hortifruti Verde', 'mercado'], ['Açougue Boi Bravo', 'mercado'], ['Bar do Zé', 'restaurante'],
  ['Pizzaria Forno a Lenha', 'restaurante'], ['Uber*Trip', 'transporte'], ['99*Corrida', 'transporte'],
  ['Estacionamento Centro', 'transporte'], ['Streamflix', 'assinatura'], ['Música+ Premium', 'assinatura'],
  ['Hotel Pousada Ipê', 'viagem'], ['Viação Cometa', 'viagem'], ['Casa & Construção', 'casa'],
  ['Móveis Lar', 'casa'], ['Floricultura Jardim', 'varejo'], ['Papelaria Traço', 'varejo'],
  ['Mercado Livre*Loja', 'varejo'], ['Lanchonete Ponto Certo', 'restaurante'], ['Sorveteria Polar', 'restaurante'],
]
const PIX_DESCRIPTIONS = [
  'aluguel', 'Aluguel nov', 'mercado', 'pizza de sexta', 'divisão do churrasco', 'presente', 'conta de luz',
  'Pagamento', 'pix', 'mensalidade', 'reembolso', 'empréstimo', 'Obrigado!', 'vaquinha', 'diarista', 'frete',
]
const BOLETO_DESCRIPTIONS = ['Boleto energia', 'Boleto internet', 'Boleto condomínio', 'Boleto faculdade', 'Boleto cartão', 'Boleto IPVA']
const FRAUD_DESCRIPTIONS = ['ajuste operacional', 'Ajuste Operacional', 'AJUSTE OPERACIONAL', 'ajuste operacional ref']

export const EMPLOYEES: [number, string, string, string, string][] = [
  [1, 'Helena Prado', 'Head de Risco', 'Risco', '2019-03-11'],
  [2, 'Caio Menezes', 'Engenheiro de Dados', 'Dados', '2021-08-02'],
  [3, 'Rafael Toledo', 'Analista de Suporte N2', 'Suporte', '2023-02-13'],
  [4, 'Beatriz Nogueira', 'Analista de Risco', 'Risco', '2022-05-16'],
  [5, 'Marcos Vinícius Lima', 'Analista de Risco Pleno', 'Risco', '2020-10-05'],
  [6, 'Juliana Castro', 'Gerente de Atendimento', 'Atendimento', '2018-07-23'],
  [7, 'Thiago Rezende', 'Analista de Suporte N1', 'Suporte', '2024-01-08'],
  [8, 'Patrícia Almeida', 'Analista de Suporte N1', 'Suporte', '2024-09-02'],
  [9, 'Gustavo Ferraz', 'Engenheiro de Software', 'Plataforma', '2022-11-21'],
  [10, 'Larissa Okada', 'Product Manager', 'Produto', '2023-06-12'],
  [11, 'Felipe Andrade', 'Analista de Compliance', 'Compliance', '2021-03-29'],
  [12, 'Camila Duarte', 'Atendente', 'Atendimento', '2025-02-17'],
  [13, 'Rodrigo Sampaio', 'Atendente', 'Atendimento', '2025-04-07'],
  [14, 'Natália Freitas', 'Diretora de Operações', 'Diretoria', '2017-01-16'],
]

const pad = (n: number) => String(n).padStart(2, '0')

/** Minutes since 2026-11-01 00:00 → 'YYYY-MM-DD HH:MM:SS' (November 2026 only). */
function novTs(day: number, minuteOfDay: number, second = 0): string {
  const extraDays = Math.floor(minuteOfDay / 1440)
  const m = minuteOfDay % 1440
  return `2026-11-${pad(day + extraDays)} ${pad(Math.floor(m / 60))}:${pad(m % 60)}:${pad(second)}`
}

/** Adds minutes to a 'YYYY-MM-DD HH:MM:SS' timestamp, keeping the same format. */
function addMinutes(ts: string, minutes: number): string {
  const d = new Date(`${ts.replace(' ', 'T')}Z`)
  d.setUTCMinutes(d.getUTCMinutes() + minutes)
  return d.toISOString().slice(0, 19).replace('T', ' ')
}

function slug(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, '.')
}

interface CustomerRow {
  key: string
  fullName: string
  email: string
  city: string
  state: string
  birthDate: string
  createdAt: string
  kind: 'regular' | 'mule' | 'intermediate' | 'final'
}

interface AccountRow {
  key: string
  customerKey: string
  number: string
  type: 'checking' | 'savings'
  status: 'active' | 'blocked' | 'closed'
  balance: number
  openedAt: string
}

interface DeviceRow {
  key: string
  customerKey: string
  fingerprint: string
  platform: 'ios' | 'android' | 'web'
  firstSeenAt: string
}

interface TxRow {
  accountKey: string
  kind: 'pix_out' | 'card' | 'boleto' | 'withdrawal'
  amount: number
  counterpartyKey: string | null
  merchantId: number | null
  deviceKey: string | null
  description: string | null
  status: 'completed' | 'pending' | 'reversed'
  createdAt: string
  fraud?: boolean
}

interface AccessRow {
  employeeId: number
  accountKey: string
  action: 'view_account' | 'view_statement' | 'update_limit'
  accessedAt: string
}

export interface GeneratedWorld {
  sql: string
  /** Ground truth used by tests to keep missions and clues consistent. */
  truth: {
    fraudTransactionIds: number[]
    muleAccountIds: number[]
    victimAccountIds: number[]
    intermediateAccountIds: number[]
    finalAccountId: number
  }
}

export function generateWorld(seed = SEED): GeneratedWorld {
  const r = new Random(seed)

  const randomName = () => `${r.pick(FIRST_NAMES)} ${r.pick(LAST_NAMES)} ${r.pick(LAST_NAMES)}`
  const randomDate = (fromYear: number, toYear: number) =>
    `${r.int(fromYear, toYear)}-${pad(r.int(1, 12))}-${pad(r.int(1, 28))}`
  const randomTime = () => `${pad(r.int(7, 22))}:${pad(r.int(0, 59))}:${pad(r.int(0, 59))}`

  // Customers --------------------------------------------------------------
  const customers: CustomerRow[] = []
  const emails = new Set<string>()
  const addCustomer = (kind: CustomerRow['kind'], fullName: string, createdAt: string) => {
    let email = `${slug(fullName)}@${r.pick(['gmail.com', 'outlook.com', 'yahoo.com.br', 'uol.com.br'])}`
    while (emails.has(email)) email = email.replace('@', `${r.int(1, 99)}@`)
    emails.add(email)
    const [city, state] = r.pick(CITIES)
    const c: CustomerRow = {
      key: `c${customers.length}`,
      fullName,
      email,
      city,
      state,
      birthDate: randomDate(1958, 2005),
      createdAt,
      kind,
    }
    customers.push(c)
    return c
  }

  for (let i = 0; i < 420; i++) {
    const created = r.chance(0.08) ? `2026-${pad(r.int(1, 10))}-${pad(r.int(1, 28))}` : randomDate(2019, 2025)
    addCustomer('regular', randomName(), `${created} ${randomTime()}`)
  }
  const mules = Array.from({ length: MULE_COUNT }, (_, i) =>
    addCustomer('mule', randomName(), novTs(1 + i, r.int(9 * 60, 20 * 60), r.int(0, 59))),
  )
  const intermediates = [
    addCustomer('intermediate', randomName(), `2026-10-${pad(r.int(10, 20))} ${randomTime()}`),
    addCustomer('intermediate', randomName(), `2026-10-${pad(r.int(21, 28))} ${randomTime()}`),
  ]
  const finalCustomer = addCustomer('final', 'Renata Toledo Brandão', `2025-06-14 ${randomTime()}`)

  // Accounts and devices ----------------------------------------------------
  const accounts: AccountRow[] = []
  const devices: DeviceRow[] = []
  const numbers = new Set<string>()
  const accountsByCustomer = new Map<string, AccountRow[]>()
  const devicesByCustomer = new Map<string, DeviceRow[]>()
  const muleFingerprint = r.hex(16)

  const addAccount = (c: CustomerRow, type: AccountRow['type'], balance: number, status: AccountRow['status']) => {
    let number = `${r.int(10000, 99999)}-${r.int(0, 9)}`
    while (numbers.has(number)) number = `${r.int(10000, 99999)}-${r.int(0, 9)}`
    numbers.add(number)
    const a: AccountRow = { key: `a${accounts.length}`, customerKey: c.key, number, type, status, balance, openedAt: c.createdAt }
    accounts.push(a)
    accountsByCustomer.set(c.key, [...(accountsByCustomer.get(c.key) ?? []), a])
    return a
  }
  const addDevice = (c: CustomerRow, fingerprint: string, platform: DeviceRow['platform'], firstSeenAt: string) => {
    const d: DeviceRow = { key: `d${devices.length}`, customerKey: c.key, fingerprint, platform, firstSeenAt }
    devices.push(d)
    devicesByCustomer.set(c.key, [...(devicesByCustomer.get(c.key) ?? []), d])
    return d
  }

  for (const c of customers) {
    if (c.kind === 'regular') {
      const status = r.chance(0.02) ? r.pick(['blocked', 'closed'] as const) : 'active'
      addAccount(c, 'checking', r.cents(0, 15000), status)
      if (r.chance(0.15)) addAccount(c, 'savings', r.cents(100, 40000), 'active')
      const platform = r.pick(['ios', 'android', 'android', 'web'] as const)
      addDevice(c, r.hex(16), platform, c.createdAt)
      if (r.chance(0.2)) addDevice(c, r.hex(16), r.pick(['ios', 'android', 'web'] as const), c.createdAt)
    } else if (c.kind === 'mule') {
      addAccount(c, 'checking', r.cents(40, 300), 'active')
      addDevice(c, muleFingerprint, 'android', c.createdAt)
    } else {
      addAccount(c, 'checking', r.cents(1500, 4000), 'active')
      addDevice(c, r.hex(16), r.pick(['ios', 'android'] as const), c.createdAt)
    }
  }

  const regularActive = accounts.filter((a) => {
    const owner = customers.find((c) => c.key === a.customerKey)!
    return owner.kind === 'regular' && a.status === 'active' && a.type === 'checking' && owner.createdAt < '2026-11-01'
  })
  const ownerDevice = (accountKey: string) => {
    const account = accounts.find((a) => a.key === accountKey)!
    return r.pick(devicesByCustomer.get(account.customerKey)!).key
  }

  // Legitimate activity -----------------------------------------------------
  const txs: TxRow[] = []
  const status = (): TxRow['status'] => (r.chance(0.96) ? 'completed' : r.chance(0.75) ? 'pending' : 'reversed')
  const keepOutOfBand = (amount: number) =>
    amount >= FRAUD_BAND.min && amount <= FRAUD_BAND.max ? Math.round((amount - 600) * 100) / 100 : amount

  for (let day = 1; day <= LAST_DAY; day++) {
    const count = r.int(180, 230)
    let bigOnDay = 0
    for (let i = 0; i < count; i++) {
      const account = r.pick(regularActive)
      const night = r.chance(0.04)
      const minute = night ? r.int(0, 6 * 60 - 1) : r.int(7 * 60, 23 * 60 + 59)
      const roll = r.next()
      let amount =
        roll < 0.7 ? r.cents(5, 300) : roll < 0.9 ? r.cents(300, 1500) : roll < 0.98 ? r.cents(1500, 4500) : r.cents(5000, 25000)
      if (night) amount = r.cents(5, 280)
      if (amount >= FRAUD_LIMIT) {
        bigOnDay++
        if (day === LAST_DAY && bigOnDay > 3) amount = r.cents(800, 2500)
      }
      amount = keepOutOfBand(amount)

      const kindRoll = r.next()
      const kind: TxRow['kind'] = kindRoll < 0.55 ? 'card' : kindRoll < 0.85 ? 'pix_out' : kindRoll < 0.95 ? 'boleto' : 'withdrawal'
      const base = { accountKey: account.key, amount, status: status(), createdAt: novTs(day, minute, r.int(0, 59)) }

      if (kind === 'card') {
        txs.push({ ...base, kind, counterpartyKey: null, merchantId: r.int(1, MERCHANTS.length), deviceKey: null, description: null })
      } else if (kind === 'pix_out') {
        let target = r.pick(regularActive)
        while (target.key === account.key) target = r.pick(regularActive)
        txs.push({
          ...base,
          kind,
          counterpartyKey: target.key,
          merchantId: null,
          deviceKey: ownerDevice(account.key),
          description: r.chance(0.7) ? r.pick(PIX_DESCRIPTIONS) : null,
        })
      } else if (kind === 'boleto') {
        txs.push({ ...base, kind, counterpartyKey: null, merchantId: null, deviceKey: ownerDevice(account.key), description: r.pick(BOLETO_DESCRIPTIONS) })
      } else {
        txs.push({ ...base, kind, amount: Math.min(amount, 3000), counterpartyKey: null, merchantId: null, deviceKey: null, description: 'Saque 24h' })
      }
    }
  }

  // A few honest payments inside the fraud band, always in business hours.
  for (let i = 0; i < LEGIT_IN_BAND; i++) {
    const account = r.pick(regularActive)
    const isPix = i % 2 === 0
    let target = r.pick(regularActive)
    while (target.key === account.key) target = r.pick(regularActive)
    txs.push({
      accountKey: account.key,
      kind: isPix ? 'pix_out' : 'boleto',
      amount: r.cents(FRAUD_BAND.min, FRAUD_BAND.max),
      counterpartyKey: isPix ? target.key : null,
      merchantId: null,
      deviceKey: ownerDevice(account.key),
      description: isPix ? r.pick(['aluguel', 'Aluguel nov', 'entrada do carro', 'reforma']) : r.pick(['Boleto faculdade', 'Boleto condomínio']),
      status: 'completed',
      createdAt: novTs(r.int(2, LAST_DAY - 1), r.int(9 * 60, 18 * 60), r.int(0, 59)),
    })
  }

  // The scheme ---------------------------------------------------------------
  const muleAccounts = mules.map((m) => accountsByCustomer.get(m.key)![0]!)
  const intermediateAccounts = intermediates.map((c) => accountsByCustomer.get(c.key)![0]!)
  const finalAccount = accountsByCustomer.get(finalCustomer.key)![0]!
  const victims = r.shuffle(regularActive.filter((a) => a.balance > 6000 || r.chance(0.5))).slice(0, FRAUD_NIGHTS_TOTAL)

  const nights = r.shuffle(Array.from({ length: LAST_DAY - 3 }, (_, i) => i + 3)).slice(0, 24).sort((a, b) => a - b)
  const doubleNights = new Set(r.shuffle(nights).slice(0, 12))
  const schedule: number[] = []
  for (const night of nights) {
    schedule.push(night)
    if (doubleNights.has(night)) schedule.push(night)
  }
  for (let i = 0; i < FRAUDS_ON_LAST_DAY; i++) schedule.push(LAST_DAY)

  const access: AccessRow[] = []
  const usedMinutes = new Map<number, Set<number>>()
  schedule.forEach((day, i) => {
    const used = usedMinutes.get(day) ?? new Set<number>()
    let minute = r.int(60, 5 * 60 - 1)
    while ([...used].some((u) => Math.abs(u - minute) < 20)) minute = r.int(60, 5 * 60 - 1)
    used.add(minute)
    usedMinutes.set(day, used)

    const victim = victims[i]!
    const mule = muleAccounts[i % MULE_COUNT]!
    const amount = r.cents(FRAUD_BAND.min, FRAUD_BAND.max)
    const description = r.pick(FRAUD_DESCRIPTIONS)
    txs.push({
      accountKey: victim.key,
      kind: 'pix_out',
      amount,
      counterpartyKey: mule.key,
      merchantId: null,
      deviceKey: null,
      description: description === 'ajuste operacional ref' ? `${description} ${r.int(1000, 9999)}` : description,
      status: 'completed',
      createdAt: novTs(day, minute, r.int(0, 59)),
      fraud: true,
    })

    // The insider looks the victim up minutes before the money leaves.
    access.push({ employeeId: INSIDER_EMPLOYEE_ID, accountKey: victim.key, action: 'view_account', accessedAt: novTs(day, minute - r.int(8, 40), r.int(0, 59)) })
    if (r.chance(0.6)) {
      access.push({ employeeId: INSIDER_EMPLOYEE_ID, accountKey: victim.key, action: 'view_statement', accessedAt: novTs(day, minute - r.int(2, 6), r.int(0, 59)) })
    }

    // Mule forwards to an intermediate, which forwards to the final account.
    const muleOut = Math.round(amount * 0.95 * 100) / 100
    const muleMinute = minute + r.int(60, 240)
    const intermediate = r.pick(intermediateAccounts)
    txs.push({
      accountKey: mule.key,
      kind: 'pix_out',
      amount: muleOut,
      counterpartyKey: intermediate.key,
      merchantId: null,
      deviceKey: devicesByCustomer.get(mule.customerKey)![0]!.key,
      description: r.chance(0.5) ? 'pix' : null,
      status: 'completed',
      createdAt: novTs(day, muleMinute, r.int(0, 59)),
    })
    const finalMinute = muleMinute + r.int(30, 180)
    txs.push({
      accountKey: intermediate.key,
      kind: 'pix_out',
      amount: Math.round(muleOut * 0.97 * 100) / 100,
      counterpartyKey: finalAccount.key,
      merchantId: null,
      deviceKey: devicesByCustomer.get(intermediate.customerKey)![0]!.key,
      description: r.chance(0.5) ? 'acerto' : null,
      status: 'completed',
      createdAt: novTs(day, finalMinute, r.int(0, 59)),
    })
    if (r.chance(0.5)) {
      txs.push({
        accountKey: finalAccount.key,
        kind: 'withdrawal',
        amount: r.cents(1500, 3000),
        counterpartyKey: null,
        merchantId: null,
        deviceKey: null,
        description: 'Saque 24h',
        status: 'completed',
        createdAt: novTs(day, Math.min(finalMinute + r.int(60, 300), 23 * 60 + 59), r.int(0, 59)),
      })
    }
  })

  // Routine back-office lookups during business hours.
  const staff = [1, 3, 4, 5, 6, 7, 8, 11, 12, 13]
  for (let i = 0; i < 2600; i++) {
    const day = r.int(1, LAST_DAY)
    access.push({
      employeeId: r.pick(staff),
      accountKey: r.pick(regularActive).key,
      action: r.chance(0.6) ? 'view_account' : r.chance(0.85) ? 'view_statement' : 'update_limit',
      accessedAt: novTs(day, r.int(8 * 60, 18 * 60), r.int(0, 59)),
    })
  }

  // The insider raises the PIX limit of every mule and intermediate account
  // minutes after it is opened. A separate generator keeps earlier data stable.
  const insiderRandom = new Random(seed + 1)
  for (const account of [...muleAccounts, ...intermediateAccounts]) {
    access.push({
      employeeId: INSIDER_EMPLOYEE_ID,
      accountKey: account.key,
      action: 'update_limit',
      accessedAt: addMinutes(account.openedAt, insiderRandom.int(4, 15)),
    })
  }

  // The final account keeps what it received and did not withdraw, so its
  // balance tells the story: most of the money is still sitting there.
  const cents = (v: number) => Math.round(v * 100)
  const arrived = txs.filter((t) => t.counterpartyKey === finalAccount.key).reduce((s, t) => s + cents(t.amount), 0)
  const withdrawn = txs
    .filter((t) => t.accountKey === finalAccount.key && t.kind === 'withdrawal')
    .reduce((s, t) => s + cents(t.amount), 0)
  finalAccount.balance = (cents(finalAccount.balance) + arrived - withdrawn) / 100

  // Ids follow chronological order, like a real sequence would --------------
  const byTime = <T>(rows: T[], at: (row: T) => string) =>
    rows
      .map((row, i) => ({ row, i }))
      .sort((a, b) => at(a.row).localeCompare(at(b.row)) || a.i - b.i)
      .map(({ row }) => row)

  const sortedCustomers = byTime(customers, (c) => c.createdAt)
  const customerId = new Map(sortedCustomers.map((c, i) => [c.key, i + 1]))
  const sortedAccounts = byTime(accounts, (a) => a.openedAt)
  const accountId = new Map(sortedAccounts.map((a, i) => [a.key, i + 1]))
  const sortedDevices = byTime(devices, (d) => d.firstSeenAt)
  const deviceId = new Map(sortedDevices.map((d, i) => [d.key, i + 1]))
  const sortedTxs = byTime(txs, (t) => t.createdAt)
  const sortedAccess = byTime(access, (a) => a.accessedAt)

  const id = (map: Map<string, number>, key: string | null): Literal => (key === null ? null : map.get(key)!)

  const sql = [
    SCHEMA_SQL,
    insertRows(
      'employees',
      ['id', 'full_name', 'role', 'team', 'email', 'hired_at'],
      EMPLOYEES.map(([eid, name, role, team, hired]) => [eid, name, role, team, `${slug(name)}@jacaranda.bank`.replace('.@', '@'), hired]),
    ),
    insertRows(
      'customers',
      ['id', 'full_name', 'email', 'city', 'state', 'birth_date', 'created_at'],
      sortedCustomers.map((c) => [customerId.get(c.key)!, c.fullName, c.email, c.city, c.state, c.birthDate, c.createdAt]),
    ),
    insertRows(
      'accounts',
      ['id', 'customer_id', 'number', 'type', 'status', 'balance', 'opened_at'],
      sortedAccounts.map((a) => [accountId.get(a.key)!, customerId.get(a.customerKey)!, a.number, a.type, a.status, a.balance, a.openedAt]),
    ),
    insertRows(
      'merchants',
      ['id', 'name', 'category', 'city'],
      MERCHANTS.map(([name, category], i) => [i + 1, name, category, r.pick(CITIES)[0]]),
    ),
    insertRows(
      'devices',
      ['id', 'customer_id', 'fingerprint', 'platform', 'first_seen_at'],
      sortedDevices.map((d) => [deviceId.get(d.key)!, customerId.get(d.customerKey)!, d.fingerprint, d.platform, d.firstSeenAt]),
    ),
    insertRows(
      'transactions',
      ['id', 'account_id', 'kind', 'amount', 'counterparty_account_id', 'merchant_id', 'device_id', 'description', 'status', 'created_at'],
      sortedTxs.map((t, i) => [
        i + 1,
        accountId.get(t.accountKey)!,
        t.kind,
        t.amount,
        id(accountId, t.counterpartyKey),
        t.merchantId,
        id(deviceId, t.deviceKey),
        t.description,
        t.status,
        t.createdAt,
      ]),
    ),
    insertRows(
      'access_logs',
      ['id', 'employee_id', 'account_id', 'action', 'accessed_at'],
      sortedAccess.map((a, i) => [i + 1, a.employeeId, accountId.get(a.accountKey)!, a.action, a.accessedAt]),
    ),
    'ANALYZE;',
  ].join('\n\n')

  return {
    sql,
    truth: {
      fraudTransactionIds: sortedTxs.flatMap((t, i) => (t.fraud ? [i + 1] : [])),
      muleAccountIds: muleAccounts.map((a) => accountId.get(a.key)!).sort((a, b) => a - b),
      victimAccountIds: victims.map((a) => accountId.get(a.key)!).sort((a, b) => a - b),
      intermediateAccountIds: intermediateAccounts.map((a) => accountId.get(a.key)!).sort((a, b) => a - b),
      finalAccountId: accountId.get(finalAccount.key)!,
    },
  }
}
