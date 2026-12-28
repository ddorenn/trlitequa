/** Блокчейн-модуль: второй CSV с учебными крипто-переводами и поиск возможных связей со счетами. На риск-скор не влияет. */
import { parseTime, splitCsv, type ParseResult } from "./csv";
import { clock, count, dayMonth, HOUR, money } from "./format";
import type { Graph, GraphEdge, GraphNode } from "./graph";
import type { Analysis } from "./types";

/** Кошелёк to получил сумму, посчитанную в тенге */
export interface Transfer { id: string; timestamp: string; time: number; from: string; to: string; amount: number }
export interface CryptoFile { transfers: Transfer[]; skipped: ParseResult["skipped"]; error?: string }

/** Деньги ушли со счёта, и не позже чем через час кошелёк получил столько же или чуть меньше */
export const WINDOW = HOUR, MAX_FEE = 0.03;

const NAMES = { to: ["to_wallet", "wallet"], amount: ["amount_kzt", "amount"], time: ["timestamp", "time"], from: ["from_wallet"], id: ["transfer_id", "id"] };

export function parseCrypto(raw: string): CryptoFile {
  const text = raw.replace(/^\uFEFF/, ""), fail = (error: string): CryptoFile => ({ transfers: [], skipped: [], error });
  if (!text.trim()) return fail("Файл пустой. Выберите CSV с крипто-переводами.");
  const header = text.slice(0, text.search(/\r?\n|$/));
  const delimiter = [",", ";", "\t"].sort((a, b) => header.split(b).length - header.split(a).length)[0];
  const rows = splitCsv(text, delimiter), names = rows[0].cells.map((c) => c.trim().toLowerCase());
  const column = (key: keyof typeof NAMES) => names.findIndex((n) => NAMES[key].includes(n));
  const missing = ([["to", "wallet"], ["amount", "amount"], ["time", "timestamp"]] as const).filter(([k]) => column(k) < 0).map(([, n]) => n);
  if (missing.length) return fail(`В файле не хватает колонок: ${missing.join(", ")}. Нужны кошелёк (wallet), сумма в тенге (amount) и время (timestamp).`);

  const transfers: Transfer[] = [], skipped: CryptoFile["skipped"] = [], seen = new Set<string>();
  rows.slice(1).forEach(({ line, cells }, i) => {
    const get = (key: keyof typeof NAMES) => (column(key) < 0 ? "" : cells[column(key)] ?? "").trim();
    const to = get("to"), timestamp = get("time"), time = parseTime(timestamp), id = get("id") || `C${String(i + 1).padStart(4, "0")}`;
    const amount = Number(get("amount").replace(/[\s\u00a0]/g, "").replace(",", ".") || NaN);
    const reason = !to ? "не указан кошелёк" : Number.isNaN(time) ? "дата не в формате ГГГГ-ММ-ДД ЧЧ:ММ:СС"
      : !Number.isFinite(amount) || amount <= 0 ? "сумма должна быть числом больше нуля" : seen.has(id) ? `номер ${id} повторяется` : "";
    if (reason) { skipped.push({ line, reason }); return; }
    seen.add(id); transfers.push({ id, timestamp, time, from: get("from"), to, amount });
  });
  if (!transfers.length) return { transfers, skipped, error: "В файле нет ни одной строки, которую можно прочитать." };
  return { transfers: transfers.sort((a, b) => a.time - b.time), skipped };
}

export interface Match { transfer: Transfer; txId: string; account: string; /** Сколько ещё счетов подходят к этому же переводу */ others: number }
export interface Wallet { id: string; received: number; transfers: Transfer[]; matches: Match[]; accounts: { id: string; matches: number }[]; next: Transfer[] }

export function linkWallets(a: Analysis, transfers: Transfer[]): Wallet[] {
  const wallets = new Map<string, Wallet>();
  const get = (id: string) => { let w = wallets.get(id); if (!w) wallets.set(id, (w = { id, received: 0, transfers: [], matches: [], accounts: [], next: [] })); return w; };
  for (const c of transfers) {
    // Кошелёк, который раньше уже получал деньги, пересылает их дальше: это не покупка со счёта
    const source = c.from && c.from !== c.to ? wallets.get(c.from) : undefined, w = get(c.to);
    w.received += c.amount; w.transfers.push(c);
    if (source) { source.next.push(c); continue; }
    const fits = a.txs.filter((t) => t.time <= c.time && c.time - t.time <= WINDOW && c.amount <= t.amount && c.amount >= t.amount * (1 - MAX_FEE) && !a.accounts.get(t.to)!.isShop);
    // Из нескольких подходящих операций одного счёта берём ближайшую по времени
    const nearest = new Map(fits.sort((x, y) => x.time - y.time).map((t) => [t.from, t]));
    for (const t of nearest.values()) w.matches.push({ transfer: c, txId: t.id, account: t.from, others: nearest.size - 1 });
  }
  for (const w of wallets.values()) {
    const by = new Map<string, Set<string>>();
    for (const m of w.matches) by.set(m.account, (by.get(m.account) ?? new Set()).add(m.transfer.id));
    w.accounts = [...by].map(([id, s]) => ({ id, matches: s.size })).sort((x, y) => y.matches - x.matches || a.accounts.get(y.id)!.score.score - a.accounts.get(x.id)!.score.score);
  }
  return [...wallets.values()].sort((x, y) => y.matches.length - x.matches.length || y.received - x.received);
}

/** Почему связь только возможная, простыми словами */
export const matchText = (matches: number, others: number) =>
  others ? `${others === 1 ? "подходит" : "подходят"} ещё ${count(others, "счёт", "счёта", "счетов")}` : matches > 1 ? `${count(matches, "совпадение", "совпадения", "совпадений")} с одним счётом` : "одно совпадение, может быть случайным";

/** Счета слева, кошелёк в середине, куда он переслал деньги справа */
export function walletGraph(a: Analysis, w: Wallet): Graph {
  const width = 1000, right = [...new Set(w.next.map((t) => t.to))], rows = Math.max(1, w.accounts.length, right.length), height = Math.max(300, rows * 90 + 60);
  const x = right.length ? [170, 500, 830] : [250, 750, 0];
  const y = (i: number, n: number) => height / 2 + (i - (n - 1) / 2) * 90;
  const wallet = (id: string, px: number, py: number, role: string): GraphNode => ({ id, x: px, y: py, score: 0, level: "low", role, focus: id === w.id, label: "below" });
  const nodes: GraphNode[] = [
    ...w.accounts.map(({ id }, i): GraphNode => { const s = a.accounts.get(id)!.score; return { id, x: x[0], y: y(i, w.accounts.length), score: s.score, level: s.level, role: `риск ${s.score}`, focus: false, label: "below" }; }),
    wallet(w.id, x[1], height / 2, "кошелёк"), ...right.map((id, i) => wallet(id, x[2], y(i, right.length), "следующий кошелёк")),
  ];
  const group = <T extends { amount: number; time: number; timestamp: string }>(list: T[]) => ({ amount: list.reduce((n, t) => n + t.amount, 0), time: list[0].time, title: money(list.reduce((n, t) => n + t.amount, 0)),
    note: list.length > 1 ? count(list.length, "перевод", "перевода", "переводов") : `${dayMonth(list[0].timestamp)} ${clock(list[0].timestamp)}`, bend: 0, labelAt: 0.5 });
  const edges: GraphEdge[] = [
    ...w.accounts.map(({ id }): GraphEdge => {
      const txs = [...new Set(w.matches.filter((m) => m.account === id).map((m) => m.txId))].map((t) => a.txById.get(t)!), top = txs.reduce((p, q) => (a.txScores.get(q.id)!.score > a.txScores.get(p.id)!.score ? q : p));
      return { ...group(txs), id: `${id}|${w.id}`, from: id, to: w.id, level: a.txScores.get(top.id)!.level, txIds: [top.id, ...txs.filter((t) => t !== top).map((t) => t.id)] };
    }),
    ...right.map((id): GraphEdge => ({ ...group(w.next.filter((t) => t.to === id)), id: `${w.id}|${id}`, from: w.id, to: id, level: "low", txIds: [] })),
  ];
  return { nodes, edges, width, height, hidden: 0, ring: false };
}
