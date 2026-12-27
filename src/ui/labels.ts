import type { Level, SchemeKind } from "../core/types";

export const LEVEL: Record<Level, string> = { low: "низкий", medium: "средний", high: "высокий" };
export const KIND: Record<SchemeKind, string> = {
  chain: "Цепочка посредников", cycle: "Деньги по кругу", split: "Разделили и собрали",
  fanin: "Сборный счёт", structuring: "Дробление под порог", burst: "Ночная серия",
  travel: "Карта в двух городах", amount: "Резко крупная сумма",
};
export const CHANNEL: Record<string, string> = { mobile: "приложение", web: "сайт", card: "карта", atm: "банкомат" };

export type Selection = { type: "scheme" | "tx" | "account"; id: string };
