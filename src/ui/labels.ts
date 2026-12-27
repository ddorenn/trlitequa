import type { Level, SchemeKind } from "../core/types";

export const LEVEL: Record<Level, string> = { low: "низкий", medium: "средний", high: "высокий" };
export const LEVELS: Level[] = ["high", "medium", "low"];
export const KIND: Record<SchemeKind, string> = {
  chain: "Цепочка посредников", cycle: "Деньги по кругу", split: "Разделили и собрали",
  fanin: "Сборный счёт", structuring: "Дробление под порог", burst: "Ночная серия",
  travel: "Карта в двух городах", amount: "Резко крупная сумма",
};
/** Чем подозрителен каждый вид схемы. Показываем в справке и рядом со схемой. */
export const KIND_TEXT: Record<SchemeKind, string> = {
  cycle: "Сумма прошла через несколько счетов и вернулась к отправителю. Так создают видимость оборота.",
  split: "Сумму разделили на части, провели через разные счета и снова собрали на одном. Обычная цепочка так не видна.",
  travel: "Картой платили в двух городах, а доехать за это время нельзя. Телефон и сайт не учитываем: там город может быть неточным.",
  chain: "От трёх переводов подряд. Каждый счёт в течение часа отдаёт почти всё, что получил.",
  fanin: "Деньги пришли от шести и больше людей, и почти всё ушло одним переводом. Если деньги остались на счёте, это похоже на обычный сбор.",
  structuring: "Три и больше перевода одному получателю чуть ниже круглой суммы.",
  burst: "С полуночи до пяти утра счёт быстро разослал деньги четырём и больше получателям.",
  amount: "Сумма в 8 и больше раз выше обычной для счёта. Для покупки в магазине риск ниже.",
};
export const CHANNEL: Record<string, string> = { mobile: "приложение", web: "сайт", card: "карта", atm: "банкомат" };

/** Android называет CSV по-разному, без этих типов файл в списке бывает серым */
export const CSV_TYPES = ".csv,text/csv,text/comma-separated-values,application/csv,application/vnd.ms-excel";

export type Mode = "scheme" | "tx" | "account";
export type Selection = { type: Mode; id: string };
/** Что показано в списке слева */
export interface Queue { mode: Mode; level: Level | ""; status: "" | "open" | "flagged" | "cleared" }
