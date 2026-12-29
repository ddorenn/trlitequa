/** Что видит ИИ-ассистент: только посчитанные признаки выбранного счёта. Сам файл в запрос не попадает. */
import { money } from "./format";
import type { Analysis, Scheme, Tx } from "./types";

export interface Facts {
  account: string; score: number; received: string; sent: string; operations: number; payers: number; receivers: number;
  /** Сколько счетов связаны с этим подозрительными переводами */
  group: number;
  reasons: string[];
  schemes: { summary: string; role: string; operations: string[] }[];
  topOperations: { id: string; score: number; reasons: string[] }[];
}
/** Один прошлый вопрос и ответ, чтобы ИИ помнил разговор */
export interface Turn { question: string; answer: string }
export interface Point { text: string; operations: string[] }

export function accountFacts(a: Analysis, id: string): Facts {
  const acc = a.accounts.get(id)!, txs = acc.txIds.map((t) => a.txById.get(t)!);
  /** Без направления модель путает, получил счёт деньги или отправил */
  const move = (t: Tx) => (t.from === id ? `счёт ${id} ОТПРАВИЛ ${money(t.amount)} на счёт ${t.to}` : `счёт ${id} ПОЛУЧИЛ ${money(t.amount)} со счёта ${t.from}`);
  /** «Откуда пришли деньги» модель понимает как получение, поэтому рядом пишем, что счёт сделал на самом деле */
  const role = (s: Scheme) => {
    const own = s.txIds.map((t) => a.txById.get(t)!), sum = (list: Tx[]) => money(list.reduce((n, t) => n + t.amount, 0)), out = own.filter((t) => t.from === id), inc = own.filter((t) => t.to === id);
    const did = [inc.length && `получил ${sum(inc)}`, out.length && `отправил ${sum(out)}`].filter(Boolean).join(" и ");
    return `${s.roles[id]}. В этой схеме сам счёт ${id} ${did}${inc.length ? "" : ", ничего не получал"}${out.length ? "" : ", ничего не отправлял"}`;
  };
  return {
    account: id, score: acc.score.score, received: money(acc.received), sent: money(acc.sent), operations: txs.length,
    payers: new Set(txs.filter((t) => t.to === id).map((t) => t.from)).size, receivers: new Set(txs.filter((t) => t.from === id).map((t) => t.to)).size,
    group: a.communities.find((c) => c.includes(id))?.length ?? 0, reasons: acc.score.reasons,
    schemes: a.schemes.filter((s) => acc.schemeIds.includes(s.id)).slice(0, 5).map((s) => ({ summary: s.summary, role: role(s), operations: s.txIds.filter((t) => acc.txIds.includes(t)).slice(0, 15) })),
    topOperations: txs.map((t) => { const { score, reasons } = a.txScores.get(t.id)!; return { id: t.id, score, reasons: [`${move(t)}: ${reasons[0]}`, ...reasons.slice(1)] }; }).sort((x, y) => y.score - x.score).slice(0, 6),
  };
}

const digits = (s: string) => s.replace(/\D/g, "");
/** Ответу модели не верим на слово: пункт с чужим номером, чужой суммой или обвинением не показываем. */
export function checkPoints(points: Point[], facts: Facts, question = ""): { good: Point[]; dropped: number } {
  const source = JSON.stringify(facts), codes = (s: string) => s.match(/[A-Za-zА-Яа-я]+[-_]?\d{2,}/g) ?? [], sums = (s: string) => (s.match(/\d[\d\s]*(?=\s*₸)/g) ?? []).map(digits);
  const known = new Set(codes(source)), amounts = new Set(sums(source));
  const operations = new Set([...facts.schemes.flatMap((s) => s.operations), ...facts.topOperations.map((o) => o.id)]);
  // Суммы операций счёта по направлению. Если сумма только отправлена, пункт не может говорить, что счёт её получил, и наоборот
  const moved = (word: string) => new Set(facts.topOperations.flatMap((o) => sums(o.reasons[0].split(":")[0].includes(` ${word} `) ? o.reasons[0].split(":")[0] : "")));
  const out = moved("ОТПРАВИЛ"), inc = moved("ПОЛУЧИЛ"), says = { in: /поступ|пришл|получил|получен|зачисл/i, out: /отправ|перев[её]л|переслал|ушл|переда/i };
  // «Операция получила 95 баллов» это про оценку, а не про деньги
  const rightWay = (text: string) => text.replace(/получил\S*\s+(?:[^\s₸]+\s+){0,3}?(?:балл|оценк)[а-яё]*/gi, "").split(/[.!?;](?=\s|$)/).every((part) => sums(part).every((s) =>
    out.has(s) === inc.has(s) || (out.has(s) ? !says.in.test(part) || says.out.test(part) : !says.out.test(part) || says.in.test(part))));
  // Чужой номер из вопроса можно только повторить в отказе: «по счёту ACC9999 данных нет»
  const asked = new Set([...codes(question), ...sums(question)]), denies = (text: string) => /данных нет|нет данных|нет в данных|не вижу|не указан|только про/i.test(text);
  const good = points.filter((p) => p.text.trim() && p.operations.every((o) => operations.has(o)) && codes(p.text).every((c) => known.has(c) || (asked.has(c) && denies(p.text)))
    && sums(p.text).every((s) => amounts.has(s) || (asked.has(s) && denies(p.text))) && rightWay(p.text) && !/винов|заблокир|преступник/i.test(p.text));
  return { good, dropped: points.length - good.length };
}
