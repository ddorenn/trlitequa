/** Что видит ИИ-ассистент: только посчитанные признаки выбранного счёта. Сам файл в запрос не попадает. */
import { money } from "./format";
import type { Analysis } from "./types";

export interface Facts {
  account: string; score: number; received: string; sent: string; operations: number; payers: number; receivers: number;
  /** Сколько счетов связаны с этим подозрительными переводами */
  group: number;
  reasons: string[];
  schemes: { summary: string; role: string; operations: string[] }[];
  topOperations: { id: string; score: number; reasons: string[] }[];
}
export interface Point { text: string; operations: string[] }

export function accountFacts(a: Analysis, id: string): Facts {
  const acc = a.accounts.get(id)!, txs = acc.txIds.map((t) => a.txById.get(t)!);
  return {
    account: id, score: acc.score.score, received: money(acc.received), sent: money(acc.sent), operations: txs.length,
    payers: new Set(txs.filter((t) => t.to === id).map((t) => t.from)).size, receivers: new Set(txs.filter((t) => t.from === id).map((t) => t.to)).size,
    group: a.communities.find((c) => c.includes(id))?.length ?? 0, reasons: acc.score.reasons,
    schemes: a.schemes.filter((s) => acc.schemeIds.includes(s.id)).slice(0, 5).map((s) => ({ summary: s.summary, role: s.roles[id], operations: s.txIds.filter((t) => acc.txIds.includes(t)).slice(0, 15) })),
    topOperations: txs.map((t) => ({ id: t.id, score: a.txScores.get(t.id)!.score, reasons: a.txScores.get(t.id)!.reasons })).sort((x, y) => y.score - x.score).slice(0, 12),
  };
}

const digits = (s: string) => s.replace(/\D/g, "");
/** Ответу модели не верим на слово: пункт с чужим номером, чужой суммой или обвинением не показываем. */
export function checkPoints(points: Point[], facts: Facts): { good: Point[]; dropped: number } {
  const source = JSON.stringify(facts), codes = (s: string) => s.match(/[A-Za-zА-Яа-я]+[-_]?\d{2,}/g) ?? [], sums = (s: string) => (s.match(/\d[\d\s]*(?=\s*₸)/g) ?? []).map(digits);
  const known = new Set(codes(source)), amounts = new Set(sums(source));
  const operations = new Set([...facts.schemes.flatMap((s) => s.operations), ...facts.topOperations.map((o) => o.id)]);
  const good = points.filter((p) => p.text.trim() && p.operations.every((o) => operations.has(o)) && codes(p.text).every((c) => known.has(c))
    && sums(p.text).every((s) => amounts.has(s)) && !/винов|заблокир|преступник/i.test(p.text));
  return { good, dropped: points.length - good.length };
}
