import type { Tx } from "./types";

export const REQUIRED_COLUMNS = [
  "transaction_id", "timestamp", "sender_account", "receiver_account",
  "amount", "channel", "city", "sender_account_age_days",
] as const;

export interface ParseResult {
  txs: Tx[];
  /** Ошибка, из-за которой файл нельзя открыть */
  error?: string;
  /** Строки, которые пропущены, с объяснением */
  skipped: { line: number; reason: string }[];
}

/** Разбирает CSV с кавычками. Возвращает строки вместе с номером строки в файле. */
export function splitCsv(text: string, delimiter: string) {
  const rows: { line: number; cells: string[] }[] = [];
  let cells: string[] = [], cell = "", quoted = false, line = 1, start = 1;
  const endRow = () => {
    cells.push(cell);
    if (cells.some((c) => c.trim() !== "")) rows.push({ line: start, cells });
    cells = []; cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else { if (ch === "\n") line++; cell += ch; }
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delimiter) { cells.push(cell); cell = ""; }
    else if (ch === "\n") { endRow(); line++; start = line; }
    else if (ch !== "\r") cell += ch;
  }
  endRow();
  return rows;
}

export function parseTime(value: string): number {
  const m = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?$/.exec(value);
  if (!m) return NaN;
  const [y, mo, d, h, mi, s] = m.slice(1).map((x) => Number(x ?? 0));
  if (h > 23 || mi > 59 || s > 59) return NaN;
  const time = Date.UTC(y, mo - 1, d, h, mi, s);
  // Отсекает несуществующие даты вроде 31 февраля
  return new Date(time).getUTCDate() === d && new Date(time).getUTCMonth() === mo - 1 ? time : NaN;
}

export function parseTransactions(raw: string): ParseResult {
  const text = raw.replace(/^\uFEFF/, "");
  const fail = (error: string): ParseResult => ({ txs: [], error, skipped: [] });
  if (!text.trim()) return fail("Файл пустой. Выберите CSV с транзакциями.");

  const header = text.slice(0, text.search(/\r?\n|$/));
  const delimiter = [",", ";", "\t"].sort((a, b) => header.split(b).length - header.split(a).length)[0];
  const rows = splitCsv(text, delimiter);
  const names = rows[0].cells.map((c) => c.trim().toLowerCase());
  const missing = REQUIRED_COLUMNS.filter((c) => !names.includes(c));
  if (missing.length) return fail(`В файле не хватает колонок: ${missing.join(", ")}.`);

  const at = Object.fromEntries(REQUIRED_COLUMNS.map((c) => [c, names.indexOf(c)]));
  const txs: Tx[] = [], skipped: ParseResult["skipped"] = [], seen = new Set<string>();
  for (const { line, cells } of rows.slice(1)) {
    const get = (c: (typeof REQUIRED_COLUMNS)[number]) => (cells[at[c]] ?? "").trim();
    const id = get("transaction_id"), from = get("sender_account"), to = get("receiver_account");
    const time = parseTime(get("timestamp"));
    const amountText = get("amount").replace(/[\s\u00a0]/g, "").replace(",", ".");
    const amount = Number(amountText), age = Number(get("sender_account_age_days") || NaN);
    const reason =
      !id ? "нет номера операции"
      : seen.has(id) ? `номер ${id} повторяется`
      : !from || !to ? "не указан счёт"
      : Number.isNaN(time) ? "дата не в формате ГГГГ-ММ-ДД ЧЧ:ММ:СС"
      : !amountText || !Number.isFinite(amount) || amount <= 0 ? "сумма должна быть числом больше нуля"
      : !Number.isFinite(age) || age < 0 ? "возраст счёта должен быть числом" : "";
    if (reason) { skipped.push({ line, reason }); continue; }
    seen.add(id);
    txs.push({ id, timestamp: get("timestamp"), time, from, to, amount, channel: get("channel"), city: get("city"), senderAge: age });
  }
  if (!txs.length) return { txs, skipped, error: "В файле нет ни одной строки, которую можно прочитать." };
  return { txs, skipped };
}
