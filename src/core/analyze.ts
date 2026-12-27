/** Главная функция: операции на входе, оценки, схемы и счета на выходе. */
import { buildContext } from "./context";
import { duration, HOUR, money } from "./format";
import { checkSingle } from "./rules";
import { combine, HIGH } from "./score";
import { findBursts, findChains, findCycles, findFanIn, findSplits, findStructuring, findTravel } from "./schemes";
import type { Account, Analysis, Finding, RuleId, Scheme, Tx } from "./types";

const DETECTORS = [findChains, findCycles, findSplits, findFanIn, findStructuring, findBursts, findTravel];

export function analyze(input: Tx[]): Analysis {
  const ctx = buildContext(input);
  const results = DETECTORS.map((detect) => detect(ctx));
  const schemes: Scheme[] = results.flatMap((r) => r.schemes);

  const findings = new Map<string, Finding[]>(ctx.txs.map((t) => [t.id, checkSingle(ctx, t)]));
  for (const { txId, finding } of results.flatMap((r) => r.hits)) findings.get(txId)!.push(finding);

  const txScores = new Map(ctx.txs.map((t) => [t.id, combine(findings.get(t.id)!, "сумма, время и получатель обычные для этого счёта")]));

  // Крупный разовый перевод, который не вошёл ни в одну схему, становится отдельным случаем
  const covered = new Set(schemes.flatMap((s) => s.txIds));
  for (const t of ctx.txs) {
    const s = txScores.get(t.id)!;
    if (s.score < HIGH || covered.has(t.id)) continue;
    schemes.push({
      id: `amount-${t.id}`, kind: "amount", txIds: [t.id], total: t.amount, score: 0,
      roles: { [t.from]: "отправил крупную сумму", [t.to]: "получил крупную сумму" },
      accountWeights: { [t.from]: 0.55, [t.to]: 0.35 },
      summary: `Один перевод на ${money(t.amount)}: ${s.reasons[0]}. Стоит уточнить у владельца, его ли это операция.`,
    });
  }
  for (const s of schemes) s.score = Math.max(...s.txIds.map((id) => txScores.get(id)!.score));
  schemes.sort((a, b) => b.score - a.score || b.total - a.total);

  const accounts = scoreAccounts(ctx.txs, schemes, ctx.shops);
  return {
    txs: ctx.txs, txById: new Map(ctx.txs.map((t) => [t.id, t])), txScores, accounts, schemes,
    communities: findCommunities(ctx.txs.filter((t) => txScores.get(t.id)!.score >= HIGH)),
    totalAmount: ctx.txs.reduce((s, t) => s + t.amount, 0),
  };
}

/** Риск счёта зависит от его роли в схемах: посредник получает больше, чем возможная жертва. */
function scoreAccounts(txs: Tx[], schemes: Scheme[], shops: Set<string>) {
  const accounts = new Map<string, Account>();
  const get = (id: string) => {
    let a = accounts.get(id);
    if (!a) accounts.set(id, (a = { id, sent: 0, received: 0, txIds: [], isShop: shops.has(id), schemeIds: [], score: combine([], "") }));
    return a;
  };
  for (const t of txs) {
    const from = get(t.from), to = get(t.to);
    from.sent += t.amount; from.txIds.push(t.id);
    to.received += t.amount;
    if (to !== from) to.txIds.push(t.id);
  }
  const found = new Map<string, Finding[]>();
  for (const s of schemes) {
    for (const [id, weight] of Object.entries(s.accountWeights)) {
      get(id).schemeIds.push(s.id);
      const rule = s.kind as RuleId;
      found.set(id, [...(found.get(id) ?? []), { rule, weight, strong: weight >= 0.7, text: `${s.roles[id]}: ${s.summary[0].toLowerCase()}${s.summary.slice(1)}` }]);
    }
  }
  for (const a of accounts.values()) {
    const isMule = schemes.some((s) => (s.kind === "chain" || s.kind === "split" || s.kind === "fanin") && (s.accountWeights[a.id] ?? 0) >= 0.85);
    if (isMule) found.get(a.id)!.push(...muleHints(txs.filter((t) => t.from === a.id || t.to === a.id), a.id, shops));
    a.score = combine(found.get(a.id) ?? [], a.isShop ? "много разных плательщиков в разные дни: похоже на магазин" : "счёт не участвует ни в одной подозрительной схеме");
  }
  return accounts;
}

/** Дополнительные признаки дропа. Сами по себе ничего не значат, поэтому смотрим их только у посредников. */
function muleHints(txs: Tx[], id: string, shops: Set<string>): Finding[] {
  const hints: Finding[] = [];
  let hold = Infinity;
  for (const t of txs) {
    if (t.from !== id) continue;
    const income = txs.filter((x) => x.to === id && x.time < t.time).at(-1);
    if (income) hold = Math.min(hold, t.time - income.time);
  }
  if (hold <= HOUR) hints.push({ rule: "hold", weight: 0.15, strong: false, text: `деньги пробыли на счёте всего ${duration(hold)}` });
  if (!txs.some((t) => t.from === id && shops.has(t.to))) {
    hints.push({ rule: "noShops", weight: 0.1, strong: false, text: "нет обычных покупок: деньги только приходят от людей и уходят людям" });
  }
  return hints;
}

/** Группы счетов, которые соединены подозрительными переводами (компоненты связности). */
function findCommunities(risky: Tx[]) {
  const parent = new Map<string, string>();
  const root = (x: string): string => {
    if (!parent.has(x)) parent.set(x, x);
    const p = parent.get(x)!;
    if (p === x) return x;
    const r = root(p);
    parent.set(x, r);
    return r;
  };
  for (const t of risky) parent.set(root(t.from), root(t.to));
  const groups = new Map<string, string[]>();
  for (const id of parent.keys()) groups.set(root(id), [...(groups.get(root(id)) ?? []), id]);
  return [...groups.values()].sort((a, b) => b.length - a.length);
}
