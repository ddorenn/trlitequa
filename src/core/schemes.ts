/** Поиск схем: групп операций, которые подозрительны только вместе. */
import type { Context } from "./context";
import { count, clock, duration, HOUR, MINUTE, money } from "./format";
import { distanceKm } from "./geo";
import type { Finding, Scheme, SchemeKind, Tx } from "./types";

export interface Hit { txId: string; finding: Finding }
export interface SchemeResult { schemes: Scheme[]; hits: Hit[] }

const sum = (txs: Tx[]) => txs.reduce((s, t) => s + t.amount, 0);
const pct = (x: number) => `${Math.round(x * 100)}%`;

function makeScheme(
  kind: SchemeKind, txs: Tx[], summary: string, total: number,
  accounts: Record<string, [role: string, weight: number]>,
): Scheme {
  return {
    id: `${kind}-${txs[0].id}`, kind, txIds: txs.map((t) => t.id), summary, total, score: 0,
    roles: Object.fromEntries(Object.entries(accounts).map(([a, [role]]) => [a, role])),
    accountWeights: Object.fromEntries(Object.entries(accounts).map(([a, [, w]]) => [a, w])),
  };
}

const strong = (rule: Finding["rule"], weight: number, text: string): Finding => ({ rule, weight, strong: true, text });

/** Следующий перевод той же суммы: деньги пришли и почти целиком ушли дальше. */
function nextHops(ctx: Context, tx: Tx, maxGap: number, minShare: number) {
  return (ctx.out.get(tx.to) ?? []).filter((n) =>
    n.time > tx.time && n.time - tx.time <= maxGap && n.amount <= tx.amount && n.amount >= tx.amount * minShare);
}

/** Цепочка посредников: от трёх переводов подряд, каждый не позже часа после предыдущего. */
export function findChains(ctx: Context): SchemeResult {
  const schemes: Scheme[] = [], hits: Hit[] = [];
  const next = new Map<Tx, Tx>(), hasPrevious = new Set<Tx>();
  for (const tx of ctx.txs) {
    if (tx.amount < ctx.largeAmount) continue;
    const hop = nextHops(ctx, tx, HOUR, 0.85).find((n) => !hasPrevious.has(n));
    if (hop) { next.set(tx, hop); hasPrevious.add(hop); }
  }
  for (const first of next.keys()) {
    if (hasPrevious.has(first)) continue;
    const path = [first];
    while (next.has(path.at(-1)!)) path.push(next.get(path.at(-1)!)!);
    const last = path.at(-1)!;
    if (path.length < 3) {
      hits.push({ txId: path[0].id, finding: { rule: "transit", weight: 0.3, strong: false, text: `получатель переслал ${pct(last.amount / first.amount)} суммы дальше за ${duration(last.time - first.time)}` } });
      hits.push({ txId: last.id, finding: { rule: "transit", weight: 0.45, strong: false, text: `деньги пришли и через ${duration(last.time - first.time)} почти целиком ушли дальше` } });
      continue;
    }
    const cash = last.channel === "atm" ? ", последний перевод сделан через банкомат" : "";
    const accounts: Record<string, [string, number]> = {};
    for (const t of path.slice(1)) accounts[t.from] = ["посредник", 0.9];
    accounts[first.from] ??= ["откуда пришли деньги", 0.45];
    accounts[last.to] ??= ["куда пришли деньги", 0.8];
    schemes.push(makeScheme("chain", path,
      `${money(first.amount)} прошли через ${count(path.length - 1, "посредника", "посредников", "посредников")} за ${duration(last.time - first.time)}. До конца дошло ${pct(last.amount / first.amount)}${cash}.`,
      first.amount, accounts));
    path.forEach((t, i) => hits.push({ txId: t.id, finding: strong("chain", 0.85,
      i === 0
        ? `с этого перевода началась цепочка из ${path.length} пересылок за ${duration(last.time - first.time)}`
        : `${i + 1}-й шаг цепочки: счёт переслал ${pct(t.amount / path[i - 1].amount)} денег через ${duration(t.time - path[i - 1].time)} после получения`) }));
  }
  return { schemes, hits };
}

/** Свой признак 1. Деньги по кругу: сумма вернулась на исходный счёт через другие счета. */
export function findCycles(ctx: Context): SchemeResult {
  const schemes: Scheme[] = [], hits: Hit[] = [], used = new Set<string>();
  const walk = (path: Tx[]): Tx[] | null => {
    const last = path.at(-1)!;
    if (last.to === path[0].from) return path.length >= 3 ? path : null;
    if (path.length >= 7 || path.slice(0, -1).some((t) => t.from === last.to)) return null;
    for (const n of nextHops(ctx, last, 6 * HOUR, 0.9)) {
      if (n.time - path[0].time > 24 * HOUR || used.has(n.id)) continue;
      const found = walk([...path, n]);
      if (found) return found;
    }
    return null;
  };
  for (const tx of ctx.txs) {
    if (tx.amount < ctx.largeAmount || used.has(tx.id)) continue;
    const path = walk([tx]);
    if (!path) continue;
    path.forEach((t) => used.add(t.id));
    const last = path.at(-1)!, share = pct(last.amount / tx.amount);
    schemes.push(makeScheme("cycle", path,
      `${money(tx.amount)} прошли по кругу через ${count(path.length, "счёт", "счёта", "счетов")} и вернулись к отправителю за ${duration(last.time - tx.time)}. Вернулось ${share}.`,
      tx.amount, Object.fromEntries(path.map((t, i) => [t.from, [i ? "участник круга" : "начало и конец круга", 0.8]]))));
    path.forEach((t, i) => hits.push({ txId: t.id, finding: strong("cycle", 0.85,
      i === path.length - 1
        ? `деньги вернулись на счёт ${tx.from}, с которого ушли: ${share} суммы за ${duration(last.time - tx.time)}`
        : `${i + 1}-й шаг круга: деньги вернутся на счёт ${tx.from} через ${count(path.length, "перевод", "перевода", "переводов")}`) }));
  }
  return { schemes, hits };
}

/** Свой признак 2. Сумму разделили на части, и части снова собрались на одном счёте. */
export function findSplits(ctx: Context): SchemeResult {
  const schemes: Scheme[] = [], hits: Hit[] = [];
  for (const source of ctx.txs) {
    if (source.amount < ctx.largeAmount) continue;
    const parts = (ctx.out.get(source.to) ?? []).filter((t) => t.time > source.time && t.time - source.time <= HOUR);
    const byCollector = new Map<string, { part: Tx; back: Tx }[]>();
    for (const part of parts) {
      for (const back of nextHops(ctx, part, HOUR, 0.85)) {
        if (back.to === source.to) continue;
        const list = byCollector.get(back.to) ?? [];
        if (!list.some((x) => x.part.to === part.to)) list.push({ part, back });
        byCollector.set(back.to, list);
      }
    }
    for (const [collector, branches] of byCollector) {
      const moved = sum(branches.map((b) => b.part));
      if (branches.length < 2 || moved < source.amount * 0.8 || moved > source.amount) continue;
      const txs = [source, ...branches.map((b) => b.part), ...branches.map((b) => b.back)].sort((a, b) => a.time - b.time);
      const time = duration(txs.at(-1)!.time - source.time);
      const accounts: Record<string, [string, number]> = { [source.from]: ["откуда пришли деньги", 0.45] };
      for (const b of branches) accounts[b.part.to] = ["посредник", 0.85];
      accounts[source.to] = ["разделил сумму", 0.9];
      accounts[collector] = ["собрал части", 0.85];
      schemes.push(makeScheme("split", txs,
        `${money(source.amount)} разделили на ${count(branches.length, "часть", "части", "частей")}, провели через разные счета и за ${time} собрали на счёте ${collector}.`,
        source.amount, accounts));
      hits.push({ txId: source.id, finding: strong("split", 0.8, `полученную сумму сразу разделили на ${count(branches.length, "часть", "части", "частей")} и собрали на одном счёте`) });
      for (const b of branches) {
        hits.push({ txId: b.part.id, finding: strong("split", 0.85, `часть от ${money(source.amount)}: деньги разделили и снова собрали на счёте ${collector}`) });
        hits.push({ txId: b.back.id, finding: strong("split", 0.85, `часть разделённой суммы пришла на общий счёт через ${duration(b.back.time - b.part.time)}`) });
      }
    }
  }
  return { schemes, hits };
}

/** Сборный счёт: много разных людей перевели деньги, и почти всё ушло одним переводом. */
export function findFanIn(ctx: Context): SchemeResult {
  const schemes: Scheme[] = [], hits: Hit[] = [];
  const WINDOW = 48 * HOUR;
  for (const [account, incoming] of ctx.in) {
    if (ctx.shops.has(account)) continue;
    let best: Tx[] = [];
    for (let i = 0, j = 0; j < incoming.length; j++) {
      while (incoming[j].time - incoming[i].time > WINDOW) i++;
      if (j - i + 1 > best.length) best = incoming.slice(i, j + 1);
    }
    const payers = new Set(best.map((t) => t.from)).size;
    if (payers < 6) continue;
    const total = sum(best), end = best.at(-1)!;
    const forward = (ctx.out.get(account) ?? []).find((t) =>
      t.time > end.time && t.time - end.time <= 24 * HOUR && t.amount >= total * 0.8 && t.amount <= total * 1.05);
    if (!forward) {
      for (const t of best) hits.push({ txId: t.id, finding: { rule: "collection", weight: 0.2, strong: false,
        text: `${count(payers, "человек перевёл", "человека перевели", "человек перевели")} деньги на этот счёт за двое суток, но дальше они не ушли: похоже на обычный сбор` } });
      continue;
    }
    const accounts: Record<string, [string, number]> = {};
    for (const t of best) accounts[t.from] = ["перевёл деньги на сборный счёт", 0.25];
    accounts[account] = ["сборный счёт", 0.92];
    accounts[forward.to] = ["куда пришли деньги", 0.8];
    const share = pct(forward.amount / total);
    schemes.push(makeScheme("fanin", [...best, forward],
      `${count(payers, "счёт перевёл", "счёта перевели", "счетов перевели")} ${money(total)} на один счёт. Через ${duration(forward.time - end.time)} после последнего перевода ${share} денег ушли дальше.`,
      total, accounts));
    for (const t of best) hits.push({ txId: t.id, finding: strong("fanin", 0.74,
      `получатель собрал деньги с ${payers}\u00a0разных счетов и переслал ${share} дальше`) });
    hits.push({ txId: forward.id, finding: strong("fanin", 0.85, `счёт собрал ${money(total)} с ${payers}\u00a0разных счетов и одним переводом отправил ${share}`) });
  }
  return { schemes, hits };
}

const LIMITS = [10_000, 50_000, 100_000, 200_000, 500_000, 1_000_000, 2_000_000, 5_000_000];
const limitJustAbove = (amount: number) => LIMITS.find((l) => amount < l && amount >= l * 0.98);

/** Дробление: несколько переводов одному получателю чуть ниже круглой суммы. */
export function findStructuring(ctx: Context): SchemeResult {
  const schemes: Scheme[] = [], hits: Hit[] = [];
  for (const [sender, outgoing] of ctx.out) {
    const groups = new Map<string, Tx[]>();
    for (const t of outgoing) {
      const limit = limitJustAbove(t.amount);
      if (!limit) continue;
      const key = `${t.to}|${limit}`;
      groups.set(key, [...(groups.get(key) ?? []), t]);
    }
    for (const [key, all] of groups) {
      const [receiver, limitText] = key.split("|"), limit = Number(limitText);
      // Делим на серии: пауза больше суток начинает новую серию
      const series: Tx[][] = [];
      for (const t of all) {
        const s = series.at(-1);
        if (s && t.time - s.at(-1)!.time <= 24 * HOUR) s.push(t); else series.push([t]);
      }
      for (const s of series) {
        if (s.length < 3) continue;
        const time = duration(s.at(-1)!.time - s[0].time);
        schemes.push(makeScheme("structuring", s,
          `${count(s.length, "перевод", "перевода", "переводов")} одному получателю за ${time}, каждый чуть меньше ${money(limit)}. Вместе ${money(sum(s))}.`,
          sum(s), { [sender]: ["дробил сумму", 0.78], [receiver]: ["получил все части", 0.72] }));
        for (const t of s) hits.push({ txId: t.id, finding: strong("structuring", 0.82,
          `один из ${s.length} переводов чуть ниже ${money(limit)} одному получателю за ${time}`) });
      }
    }
  }
  return { schemes, hits };
}

/** Серия быстрых переводов разным людям. Ночью это сильный признак, днём слабый. */
export function findBursts(ctx: Context): SchemeResult {
  const schemes: Scheme[] = [], hits: Hit[] = [];
  for (const [sender, outgoing] of ctx.out) {
    let i = 0;
    while (i < outgoing.length) {
      let j = i;
      while (j + 1 < outgoing.length && outgoing[j + 1].time - outgoing[j].time <= 15 * MINUTE) j++;
      const s = outgoing.slice(i, j + 1);
      i = j + 1;
      const receivers = new Set(s.map((t) => t.to)).size;
      if (receivers < 4) continue;
      const time = duration(s.at(-1)!.time - s[0].time);
      if (s.every((t) => isNight(t))) {
        const accounts: Record<string, [string, number]> = {};
        for (const t of s) accounts[t.to] = ["получил ночной перевод", 0.3];
        accounts[sender] = ["разослал деньги ночью", 0.8];
        schemes.push(makeScheme("burst", s,
          `В ${clock(s[0].timestamp)} ночи счёт за ${time} разослал ${money(sum(s))} на ${count(receivers, "разный счёт", "разных счёта", "разных счетов")}. Возможно, доступом завладел кто-то другой.`,
          sum(s), accounts));
        for (const t of s) hits.push({ txId: t.id, finding: strong("burst", 0.82, `перевод в ${clock(t.timestamp)} ночи, один из ${s.length} разным получателям за ${time}`) });
      } else if (receivers >= 8 && s[0].senderAge >= 180) {
        for (const t of s) hits.push({ txId: t.id, finding: { rule: "payout", weight: 0.18, strong: false,
          text: `один из ${s.length} дневных переводов подряд: похоже на выплату зарплаты` } });
      } else {
        for (const t of s) hits.push({ txId: t.id, finding: { rule: "burst", weight: 0.4, strong: false,
          text: `один из ${s.length} переводов разным получателям за ${time}` } });
      }
    }
  }
  return { schemes, hits };
}

export const isNight = (t: Tx) => Number(t.timestamp.slice(11, 13)) < 5;

/** Свой признак 3. Картой одного счёта платили в двух городах, а доехать за это время нельзя. */
export function findTravel(ctx: Context): SchemeResult {
  const schemes: Scheme[] = [], hits: Hit[] = [];
  const MAX_SPEED = 900; // км/ч, скорость самолёта
  for (const [account, outgoing] of ctx.out) {
    // Карта и банкомат требуют быть на месте, телефон и сайт нет
    const physical = outgoing.filter((t) => t.channel === "card" || t.channel === "atm");
    for (let i = 1; i < physical.length; i++) {
      const a = physical[i - 1], b = physical[i];
      if (a.city === b.city || !a.city || !b.city) continue;
      const gap = b.time - a.time, km = distanceKm(a.city, b.city);
      const impossible = km === null ? gap <= 30 * MINUTE : km >= 100 && km / Math.max(gap / HOUR, 1 / 60) > MAX_SPEED;
      if (!impossible) continue;
      const far = km === null ? "" : `, между ними ${km}\u00a0км`;
      schemes.push(makeScheme("travel", [a, b],
        `Картой счёта заплатили в городе ${a.city}, а через ${duration(gap)} в городе ${b.city}${far}. Один человек так не успеет: возможно, картой пользуется кто-то ещё.`,
        a.amount + b.amount, { [account]: ["карта сразу в двух городах", 0.75] }));
      hits.push({ txId: b.id, finding: strong("travel", 0.76, `${b.city} через ${duration(gap)} после оплаты в городе ${a.city}${far}: доехать нельзя`) });
      hits.push({ txId: a.id, finding: { rule: "travel", weight: 0.4, strong: false, text: `через ${duration(gap)} этой же картой заплатили в городе ${b.city}` } });
    }
  }
  return { schemes, hits };
}
