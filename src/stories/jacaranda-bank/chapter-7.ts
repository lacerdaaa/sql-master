import type { Chapter } from '../../engine/types'

const FRAUD = "kind = 'pix_out' AND device_id IS NULL"
const NETWORK = '414, 482, 486, 487, 488, 489, 490, 491, 492'
const BLOCKED = "SELECT id FROM accounts WHERE status = 'blocked'"

const REFUNDS_TABLE = `CREATE TABLE refunds (
  id serial PRIMARY KEY,
  transaction_id integer NOT NULL REFERENCES transactions (id),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  refunded_at timestamp NOT NULL DEFAULT now()
);`

const REFUNDS_STRUCTURE = `SELECT 'column' AS kind, column_name AS name, data_type AS detail FROM information_schema.columns WHERE table_name = 'refunds'
UNION ALL SELECT 'constraint', contype::text, COUNT(*)::text FROM pg_constraint WHERE conrelid = to_regclass('refunds') AND contype IN ('p', 'f', 'c') GROUP BY contype
UNION ALL SELECT 'references', confrelid::regclass::text, '' FROM pg_constraint WHERE conrelid = to_regclass('refunds') AND contype = 'f'`

export const CHAPTER_7: Chapter = {
  id: 'jacaranda-7',
  number: 7,
  title: 'Fechando o cerco',
  synopsis:
    'Terça, 8 de dezembro. Investigar era ler. Agora é escrever: bloquear, estornar, registrar e deixar o sistema mais rápido, sem quebrar nada em produção.',
  missions: [
    {
      id: 'j7-freeze',
      title: 'Congelar a conta',
      concepts: ['UPDATE', 'RETURNING'],
      briefing: [
        { from: 'natalia', text: 'A ordem judicial chegou. A conta 414 precisa ser bloqueada agora.' },
        {
          from: 'caio',
          text: 'UPDATE muda linhas que já existem. O WHERE é o que separa um bloqueio de um desastre: sem ele, o banco inteiro fica bloqueado.',
        },
      ],
      task: "Mude o status da conta 414 para 'blocked'. Nenhuma outra conta pode mudar.",
      lesson: {
        title: 'UPDATE … SET … WHERE',
        body: 'UPDATE tabela SET coluna = valor WHERE condição altera as linhas que passam pelo WHERE. Sem WHERE, altera todas. RETURNING, no fim, mostra as linhas como ficaram: é o jeito de conferir o que você mexeu.',
        example: "UPDATE customers\nSET city = 'Ribeirão Preto'\nWHERE id = 10\nRETURNING id, city;",
      },
      solution: "UPDATE accounts SET status = 'blocked' WHERE id = 414",
      verify: BLOCKED,
      check: {},
      hints: [
        "A tabela é accounts e a coluna é status: SET status = 'blocked'.",
        'Não esqueça o WHERE id = 414. Acrescente RETURNING id, status para ver o resultado.',
        "UPDATE accounts SET status = 'blocked' WHERE id = 414 RETURNING id, status;",
      ],
      xp: 175,
      clue: {
        title: 'Congelada',
        body: 'A conta 414 está bloqueada. O dinheiro que ainda estava nela não sai mais de lá.',
      },
    },
    {
      id: 'j7-block-network',
      title: 'A rede inteira',
      concepts: ['UPDATE com IN', 'Subquery no UPDATE'],
      briefing: [
        { from: 'helena', text: `As outras contas da rede também: ${NETWORK}. Todas.` },
        { from: 'caio', text: 'E só elas. Se um cliente honesto acordar com a conta bloqueada, a gente vira notícia.' },
      ],
      task: `Bloqueie as contas ${NETWORK}, sem mexer em nenhuma outra.`,
      lesson: {
        title: 'Escolhendo várias linhas',
        body: 'O WHERE de um UPDATE aceita tudo o que o WHERE de um SELECT aceita: IN com lista, IN com subquery, EXISTS. Uma boa prática é rodar antes um SELECT com o mesmo WHERE e conferir quais linhas seriam afetadas.',
        example: "UPDATE accounts\nSET status = 'active'\nWHERE id IN (SELECT account_id FROM transactions WHERE amount > 20000);",
      },
      solution: `UPDATE accounts SET status = 'blocked' WHERE id IN (${NETWORK})`,
      verify: BLOCKED,
      check: {},
      hints: [
        `Uma lista com IN resolve: WHERE id IN (${NETWORK}).`,
        "Confira antes com SELECT id, status FROM accounts WHERE id IN (…). Outras contas do banco já estavam bloqueadas por outros motivos e devem continuar assim.",
        `UPDATE accounts SET status = 'blocked' WHERE id IN (${NETWORK}) RETURNING id;`,
      ],
      xp: 175,
      clue: {
        title: 'Rede fora do ar',
        body: 'As nove contas da rede estão bloqueadas, e nenhuma conta honesta foi tocada.',
      },
    },
    {
      id: 'j7-credit',
      title: 'Devolvendo o dinheiro',
      concepts: ['UPDATE … FROM'],
      briefing: [
        {
          from: 'natalia',
          text: 'O conselho decidiu: o banco devolve tudo às vítimas hoje e cobra na Justiça depois. Cada uma recebe de volta o valor exato que perdeu.',
        },
        { from: 'caio', text: 'O valor está em transactions, o saldo está em accounts. UPDATE … FROM junta as duas tabelas no próprio UPDATE.' },
      ],
      task: 'Some ao saldo (balance) da conta de cada vítima o valor do PIX sem aparelho que saiu dela. Nenhum outro saldo pode mudar.',
      lesson: {
        title: 'UPDATE … FROM',
        body: 'No Postgres, UPDATE tabela SET … FROM outra WHERE ligação atualiza usando dados de outra tabela, como um JOIN. A ligação vai no WHERE. No SQL Server a ideia é a mesma, com UPDATE … FROM … JOIN.',
        example:
          "UPDATE accounts a\nSET balance = a.balance + 10\nFROM customers c\nWHERE c.id = a.customer_id AND c.state = 'MG';",
      },
      solution: `UPDATE accounts a SET balance = a.balance + t.amount FROM transactions t WHERE t.account_id = a.id AND t.${FRAUD.replace(' AND ', ' AND t.')}`,
      verify: 'SELECT id, balance FROM accounts',
      check: {},
      hints: [
        'Comece com UPDATE accounts a SET balance = a.balance + t.amount FROM transactions t.',
        `No WHERE: t.account_id = a.id AND t.${FRAUD.replace(' AND ', ' AND t.')}.`,
        `UPDATE accounts a SET balance = a.balance + t.amount FROM transactions t WHERE t.account_id = a.id AND t.${FRAUD.replace(' AND ', ' AND t.')} RETURNING a.id, a.balance;`,
      ],
      xp: 200,
      clue: {
        title: 'Quarenta saldos refeitos',
        body: 'Cada uma das quarenta vítimas recebeu de volta, centavo por centavo, o que perdeu.',
      },
    },
    {
      id: 'j7-refunds-table',
      title: 'O livro de estornos',
      concepts: ['CREATE TABLE', 'PRIMARY KEY', 'FOREIGN KEY', 'CHECK'],
      briefing: [
        { from: 'helena', text: 'Auditoria vai perguntar o que foi devolvido, quando e por quê. Isso precisa ficar registrado numa tabela própria.' },
        {
          from: 'caio',
          text: 'E com regras no próprio banco: chave primária, ligação obrigatória com a transação original e valor sempre positivo. Regra no banco não depende de ninguém lembrar.',
        },
      ],
      task: 'Crie a tabela refunds com: id (serial, chave primária), transaction_id (integer, obrigatório, chave estrangeira para transactions), amount (numeric(12,2), obrigatório, maior que zero) e refunded_at (timestamp, obrigatório, padrão now()).',
      lesson: {
        title: 'CREATE TABLE e constraints',
        body: 'Constraints são regras que o banco garante sozinho. PRIMARY KEY identifica cada linha; REFERENCES cria uma chave estrangeira, que só aceita valores que existem na outra tabela; CHECK recusa valores que não passam na condição; NOT NULL proíbe vazio; DEFAULT preenche quando você não informa.',
        example:
          'CREATE TABLE notes (\n  id serial PRIMARY KEY,\n  customer_id integer NOT NULL REFERENCES customers (id),\n  body text NOT NULL CHECK (length(body) > 0),\n  created_at timestamp NOT NULL DEFAULT now()\n);',
      },
      solution: REFUNDS_TABLE,
      verify: REFUNDS_STRUCTURE,
      check: {},
      hints: [
        'Uma coluna por linha, separadas por vírgula, dentro de CREATE TABLE refunds ( … ).',
        'transaction_id integer NOT NULL REFERENCES transactions (id) e amount numeric(12,2) NOT NULL CHECK (amount > 0).',
        REFUNDS_TABLE,
      ],
      xp: 200,
      clue: {
        title: 'Regras no banco',
        body: 'A tabela de estornos existe, e o próprio banco recusa um estorno sem transação de origem ou com valor zero.',
      },
    },
    {
      id: 'j7-atomic',
      title: 'Tudo ou nada',
      concepts: ['BEGIN', 'COMMIT', 'INSERT … SELECT'],
      briefing: [
        {
          from: 'caio',
          text: 'Registrar o estorno e marcar a transação original como revertida são duas operações. Se a segunda falhar, a primeira não pode ficar sozinha. Isso é transação.',
        },
        { from: 'natalia', text: 'Deixei pronta a criação da tabela. O resto é com você.' },
      ],
      task: "Numa transação: registre em refunds um estorno para cada PIX sem aparelho (transaction_id e amount), e mude o status desses PIX para 'reversed'. Confirme no fim.",
      lesson: {
        title: 'Transações',
        body: 'BEGIN abre uma transação; COMMIT confirma tudo de uma vez; ROLLBACK desfaz tudo desde o BEGIN. Se um comando falhar no meio, nada do que veio antes fica pela metade. INSERT INTO tabela (colunas) SELECT … insere de uma vez todas as linhas que a consulta devolver.',
        example:
          "BEGIN;\nINSERT INTO notes (customer_id, body)\nSELECT id, 'cliente antigo' FROM customers WHERE created_at < '2020-01-01';\nUPDATE customers SET city = city WHERE created_at < '2020-01-01';\nCOMMIT;",
      },
      starterSql: `${REFUNDS_TABLE}\n\n`,
      solution: `${REFUNDS_TABLE}\nBEGIN;\nINSERT INTO refunds (transaction_id, amount) SELECT id, amount FROM transactions WHERE ${FRAUD};\nUPDATE transactions SET status = 'reversed' WHERE ${FRAUD};\nCOMMIT;`,
      verify:
        "SELECT (SELECT COUNT(*) FROM refunds), (SELECT SUM(amount) FROM refunds), (SELECT COUNT(*) FROM transactions WHERE status = 'reversed')",
      check: {},
      hints: [
        `Depois do CREATE TABLE: BEGIN; INSERT INTO refunds (transaction_id, amount) SELECT id, amount FROM transactions WHERE ${FRAUD};`,
        `Em seguida: UPDATE transactions SET status = 'reversed' WHERE ${FRAUD}; e COMMIT;`,
        `${REFUNDS_TABLE}\nBEGIN;\nINSERT INTO refunds (transaction_id, amount) SELECT id, amount FROM transactions WHERE ${FRAUD};\nUPDATE transactions SET status = 'reversed' WHERE ${FRAUD};\nCOMMIT;`,
      ],
      xp: 225,
      clue: {
        title: 'Registrado',
        body: 'Quarenta estornos no livro, quarenta transações marcadas como revertidas, tudo confirmado de uma vez.',
      },
    },
    {
      id: 'j7-index',
      title: 'A consulta lenta',
      concepts: ['CREATE INDEX', 'EXPLAIN'],
      briefing: [
        {
          from: 'caio',
          text: 'Os alertas novos procuram, o tempo todo, quem recebeu PIX de quem. Hoje o banco lê a tabela inteira de transações a cada busca.',
        },
        {
          from: 'helena',
          text: 'Roda um EXPLAIN de uma busca por counterparty_account_id = 414 e vê com os seus olhos. Depois resolve.',
        },
      ],
      task: 'Faça com que a busca SELECT * FROM transactions WHERE counterparty_account_id = 414 deixe de ler a tabela inteira (Seq Scan) e passe a usar um índice.',
      lesson: {
        title: 'Índices e EXPLAIN',
        body: 'EXPLAIN mostra o plano que o banco vai usar. "Seq Scan" lê todas as linhas; "Index Scan" ou "Bitmap Index Scan" vai direto ao que interessa. CREATE INDEX ON tabela (coluna) cria um índice; ele acelera buscas por essa coluna e custa um pouco em cada escrita. EXPLAIN ANALYZE roda de verdade e mostra os tempos.',
        example: 'EXPLAIN SELECT * FROM access_logs WHERE employee_id = 3;\n\nCREATE INDEX ON access_logs (employee_id);',
      },
      solution: 'CREATE INDEX ON transactions (counterparty_account_id)',
      verify: 'EXPLAIN SELECT * FROM transactions WHERE counterparty_account_id = 414',
      check: { verifyPattern: 'Index' },
      hints: [
        'Rode EXPLAIN SELECT * FROM transactions WHERE counterparty_account_id = 414 e procure "Seq Scan" no plano.',
        'Um índice na coluna do filtro resolve: CREATE INDEX ON transactions (…).',
        'CREATE INDEX ON transactions (counterparty_account_id);\nEXPLAIN SELECT * FROM transactions WHERE counterparty_account_id = 414;',
      ],
      xp: 225,
      clue: {
        title: 'Direto ao ponto',
        body: 'Com o índice, a busca deixa de ler a tabela inteira e vai direto às linhas da conta. O alerta pode rodar a cada minuto sem pesar.',
      },
    },
    {
      id: 'j7-closing',
      title: 'Fechando o cerco',
      concepts: ['Script completo', 'Tudo junto'],
      boss: true,
      briefing: [
        {
          from: 'natalia',
          text: 'Amanhã cedo o banco abre como se nada tivesse acontecido para os clientes. Hoje à noite roda um script só, numa transação só.',
        },
        { from: 'helena', text: 'Você começou lendo tabelas. Hoje você escreve nelas. Sem ajuda.' },
      ],
      task: `Numa única transação confirmada: bloqueie as contas ${NETWORK}; devolva a cada vítima o valor do seu PIX sem aparelho; crie a tabela refunds (id serial chave primária, transaction_id integer, amount numeric(12,2), refunded_at timestamp com padrão now()); registre nela um estorno por PIX sem aparelho; e marque esses PIX como 'reversed'.`,
      lesson: {
        title: 'Um script de produção',
        body: 'Scripts que mexem em dados de verdade seguem uma receita: abrir a transação, fazer cada passo conferindo com RETURNING ou com um SELECT, e só então confirmar. Se algo sair do esperado, ROLLBACK e nada aconteceu.',
        example: "BEGIN;\nUPDATE …;\nSELECT … -- conferir\nINSERT …;\nCOMMIT; -- ou ROLLBACK;",
      },
      solution: `BEGIN;
UPDATE accounts SET status = 'blocked' WHERE id IN (${NETWORK});
UPDATE accounts a SET balance = a.balance + t.amount FROM transactions t WHERE t.account_id = a.id AND t.${FRAUD.replace(' AND ', ' AND t.')};
${REFUNDS_TABLE}
INSERT INTO refunds (transaction_id, amount) SELECT id, amount FROM transactions WHERE ${FRAUD};
UPDATE transactions SET status = 'reversed' WHERE ${FRAUD};
COMMIT;`,
      verify: `SELECT (SELECT string_agg(id::text, ',' ORDER BY id) FROM accounts WHERE status = 'blocked'), (SELECT SUM(balance) FROM accounts), (SELECT COUNT(*) FROM refunds), (SELECT SUM(amount) FROM refunds), (SELECT COUNT(*) FROM transactions WHERE status = 'reversed')`,
      check: {},
      hints: [],
      xp: 500,
      clue: {
        title: 'Caso encerrado',
        body: 'Contas bloqueadas, vítimas ressarcidas, estornos registrados, transações revertidas. Tudo num script só, confirmado de uma vez.',
      },
    },
  ],
  epilogue: [
    { from: 'natalia', text: 'O banco abriu hoje como se nada tivesse acontecido. Para os clientes, é exatamente isso que importa.' },
    { from: 'caio', text: 'Os alertas que a gente escreveu esta semana já estão rodando. O próximo golpe desse tipo dura uma noite, não um mês.' },
    { from: 'helena', text: 'Uma semana atrás você não sabia o nome de ninguém aqui. Bem-vindo ao time, de verdade.' },
  ],
}
