/**
 * Importar despesas do Excel do contabilista (lido no navegador, nunca enviado nem guardado).
 *
 * Cada linha precisa de descrição e valor; a data é opcional (sem ela vale o mês
 * escolhido). A categoria adivinha-se pelo n.º da conta (plano de contas SNC, quando o
 * ficheiro o traz) ou por palavras da descrição, e pode sempre ser corrigida linha a linha.
 * Contas que não são gastos (classes 1–5 e 7: bancos, clientes, rendimentos…) ficam de fora.
 */
import type { Table } from "@/lib/migration/table";
import { normalizeHeader, parseImportDate } from "@/lib/migration/zappy";
import type { ExpenseCategory } from "./finance";

export type ExpenseColumns = {
  date: number;
  account: number;
  description: number;
  amount: number;
};

const GUESSES: [RegExp, keyof ExpenseColumns][] = [
  [
    /^(data|data documento|data do documento|data doc|dia|data lancamento)$/,
    "date",
  ],
  [
    /^(conta|n conta|numero conta|codigo|cod|codigo conta|conta snc)$/,
    "account",
  ],
  [
    /^(descricao|designacao|nome|nome da conta|descritivo|fornecedor|entidade|texto|rubrica)$/,
    "description",
  ],
  [
    /^(valor|montante|debito|total|valor eur|valor total|importancia|saldo|gasto)$/,
    "amount",
  ],
];

/** Colunas adivinhadas pelos nomes do cabeçalho (−1 = não encontrada). */
export function guessExpenseColumns(header: string[]): ExpenseColumns {
  const cols: ExpenseColumns = {
    date: -1,
    account: -1,
    description: -1,
    amount: -1,
  };
  header.forEach((h, i) => {
    const n = normalizeHeader(h);
    for (const [re, field] of GUESSES)
      if (re.test(n) && cols[field] === -1) {
        cols[field] = i;
        break;
      }
  });
  return cols;
}

/**
 * Valor em euros → cêntimos: "1.234,56", "1234,56", "1 234,56 €", "1234.56" (Excel),
 * "(12,00)" e "-12,00" dão negativo. null se não for um número.
 */
export function parseAmount(raw: string): number | null {
  let s = raw.trim().replace(/[\s\u00a0€]/g, "");
  if (!s) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(s)) {
    sign = -1;
    s = s.slice(1, -1);
  }
  if (s.startsWith("-")) {
    sign = -sign;
    s = s.slice(1);
  }
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s))
    s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  else s = s.replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  return sign * Math.round(Number(s) * 100);
}

/** Plano de contas SNC: prefixo mais comprido primeiro. */
const ACCOUNTS: [string, ExpenseCategory][] = [
  ["6221", "accounting"],
  ["6222", "marketing"],
  ["6224", "contractors"],
  ["6225", "bank_fees"],
  ["6226", "maintenance"],
  ["6261", "rent"],
  ["6262", "utilities"],
  ["6263", "insurance"],
  ["6267", "maintenance"],
  ["8121", "income_tax"],
  ["812", "income_tax"],
  ["621", "contractors"],
  ["623", "supplies"],
  ["624", "utilities"],
  ["691", "interest"],
  ["61", "supplies"],
  ["62", "other"],
  ["63", "staff"],
  ["64", "depreciation"],
  ["68", "other"],
  ["69", "interest"],
];

const WORDS: [RegExp, ExpenseCategory][] = [
  [
    /\b(salario|vencimento|ordenado|seguranca social|tsu|subsidio de (ferias|natal)|pessoal)/,
    "staff",
  ],
  [/\b(recibo verde|honorario|prestador|subcontrat)/, "contractors"],
  [/\b(renda|aluguer)/, "rent"],
  [
    /\b(eletricidade|electricidade|edp|luz|agua|gas|internet|telefone|comunicac|meo|nos|vodafone)\b/,
    "utilities",
  ],
  [/\b(material|consumive|gel|toalha|fita|ligadura|luva)/, "supplies"],
  [/\b(contabil|avenca|advogad|jurist)/, "accounting"],
  [/\b(limpeza|manutencao|reparac|conservac)/, "maintenance"],
  [
    /\b(software|subscric|licenca|moloni|supabase|vercel|google|microsoft)/,
    "software",
  ],
  [/\b(publicidade|anuncio|marketing|facebook|instagram)/, "marketing"],
  [/\b(seguro)/, "insurance"],
  [/\b(comissao|comissoes|tpa|terminal|sibs|banc)/, "bank_fees"],
  [/\b(amortiz|depreciac)/, "depreciation"],
  [/\b(juro)/, "interest"],
  [/\b(irc|imposto sobre o rendimento)/, "income_tax"],
];

function plain(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * Categoria provável. "skip" = conta que não é um gasto (bancos, clientes, rendimentos…);
 * null = não se sabe (a pessoa escolhe).
 */
export function guessCategory(
  account: string,
  description: string,
): ExpenseCategory | "skip" | null {
  const code =
    account.replace(/\D/g, "") ||
    /^\s*(\d{2,8})\b/.exec(description)?.[1] ||
    "";
  if (code) {
    if (/^[1-57]/.test(code) || /^8(?!12)/.test(code)) return "skip";
    for (const [prefix, cat] of ACCOUNTS)
      if (code.startsWith(prefix)) return cat;
  }
  const text = plain(description);
  for (const [re, cat] of WORDS) if (re.test(text)) return cat;
  return null;
}

export type ExpenseImportRow = {
  /** N.º da linha no ficheiro (1 = cabeçalho). */
  line: number;
  date: string;
  description: string;
  amountCents: number;
  category: ExpenseCategory | null;
  /** Vai ser importada (a pessoa pode tirar). */
  include: boolean;
  /** Porque fica de fora por omissão (conta que não é gasto, valor negativo…). */
  note: string | null;
};

/**
 * Linhas para pré-visualizar. `month` = "AAAA-MM-01" usado quando não há coluna de data
 * (ou a data não se lê). Linhas sem descrição ou sem valor não aparecem.
 */
export function buildExpenseImport(
  table: Table,
  cols: ExpenseColumns,
  month: string,
  today: string,
): ExpenseImportRow[] {
  const rows: ExpenseImportRow[] = [];
  const cell = (r: string[], i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");
  const lastDay = new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0),
  )
    .toISOString()
    .slice(0, 10);
  table.slice(1).forEach((r, i) => {
    const account = cell(r, cols.account);
    const desc = cell(r, cols.description) || account;
    const amount = parseAmount(cell(r, cols.amount));
    if (!desc || amount === null || amount === 0) return;
    if (/^total/i.test(plain(desc))) return;
    const parsed =
      cols.date >= 0 ? parseImportDate(cell(r, cols.date), today) : null;
    const date = parsed && parsed !== "partial" ? parsed : lastDay;
    const guess = guessCategory(account, desc);
    let note: string | null = null;
    if (guess === "skip") note = "Não é uma despesa (conta de outra classe)";
    else if (amount < 0) note = "Valor negativo (devolução ou acerto)";
    else if (guess === null) note = "Escolha a categoria";
    const description = (
      account && !desc.startsWith(account) ? `${account} ${desc}` : desc
    ).slice(0, 120);
    rows.push({
      line: i + 2,
      date,
      description,
      amountCents: Math.abs(amount),
      category: guess === "skip" ? null : guess,
      include: guess !== "skip" && amount > 0 && guess !== null,
      note,
    });
  });
  return rows;
}

/**
 * Os ficheiros do contabilista trazem às vezes título e datas antes do cabeçalho: devolve
 * a tabela a começar na 1.ª linha (das 15 primeiras) com descrição/conta e valor.
 */
export function fromHeaderRow(table: Table): Table {
  const i = table.slice(0, 15).findIndex((r) => {
    const c = guessExpenseColumns(r);
    return c.amount >= 0 && (c.description >= 0 || c.account >= 0);
  });
  return i > 0 ? table.slice(i) : table;
}
