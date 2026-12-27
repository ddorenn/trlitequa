import type { Tx } from "./types";

/** Общие сведения о файле, которыми пользуются все правила. */
export interface Context {
  txs: Tx[];
  out: Map<string, Tx[]>;
  in: Map<string, Tx[]>;
  medianAmount: number;
  /** Ниже этой суммы цепочки не ищем: мелкие совпадения дают ложные тревоги */
  largeAmount: number;
  shops: Set<string>;
}

export const median = (values: number[]) => {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const groupBy = (txs: Tx[], key: (t: Tx) => string) => {
  const map = new Map<string, Tx[]>();
  for (const t of txs) {
    const list = map.get(key(t));
    if (list) list.push(t); else map.set(key(t), [t]);
  }
  return map;
};

/**
 * Магазин или сервис: много разных плательщиков в разные дни, сам денег не отправляет.
 * Этот вывод мы делаем из данных, в файле такой пометки нет.
 */
function findShops(incoming: Map<string, Tx[]>, outgoing: Map<string, Tx[]>) {
  const shops = new Set<string>();
  for (const [account, txs] of incoming) {
    const payers = new Set(txs.map((t) => t.from)).size;
    const days = new Set(txs.map((t) => t.timestamp.slice(0, 10))).size;
    if (payers >= 12 && days >= 8 && !outgoing.has(account)) shops.add(account);
  }
  return shops;
}

export function buildContext(input: Tx[]): Context {
  const txs = [...input].sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
  const out = groupBy(txs, (t) => t.from), incoming = groupBy(txs, (t) => t.to);
  const medianAmount = median(txs.map((t) => t.amount));
  return { txs, out, in: incoming, medianAmount, largeAmount: medianAmount * 5, shops: findShops(incoming, out) };
}
