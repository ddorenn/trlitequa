/**
 * npm run make-data: создаёт вымышленные файлы для дополнительных разделов.
 * data/labeled.csv: операции с разметкой для метрик качества. Сценарии придуманы нами, в том числе такие, где правила должны ошибиться.
 * data/crypto.csv: учебные крипто-переводы к демо-файлу организаторов.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { analyze } from "../src/core/analyze";
import { parseTransactions } from "../src/core/csv";

let seed = 20261228;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1)), pick = <T>(list: T[]) => list[int(0, list.length - 1)];
const pad = (n: number, w = 2) => String(n).padStart(w, "0");
const stamp = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace("T", " ");
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, START = Date.UTC(2026, 9, 1);

interface Row { time: number; from: string; to: string; amount: number; channel: string; city: string; fraud: 0 | 1; story: string }
const rows: Row[] = [], CITIES = ["Алматы", "Астана", "Актобе", "Шымкент", "Караганда"];
const people = Array.from({ length: 150 }, (_, i) => `LAB${pad(i + 1, 4)}`), shops = Array.from({ length: 10 }, (_, i) => `LAB${pad(i + 901, 4)}`);
const home = new Map([...people, ...shops].map((p) => [p, pick(CITIES)])), age = new Map(people.map((p) => [p, int(60, 2500)]));
let free = [...people];
/** Каждому сценарию свои люди, чтобы разметка не путалась */
const take = (n: number) => { if (free.length < n) free = [...people]; return Array.from({ length: n }, () => free.splice(int(0, free.length - 1), 1)[0]); };
const add = (time: number, from: string, to: string, amount: number, fraud: 0 | 1, story: string, channel = pick(["mobile", "mobile", "web"]), city = home.get(from)!) =>
  rows.push({ time, from, to, amount: Math.round(amount / 100) * 100, channel, city, fraud, story });
const day = (h1 = 9, h2 = 20) => START + int(1, 27) * DAY + int(h1, h2) * HOUR + int(0, 59) * MIN + int(0, 59) * 1000;

// Обычная жизнь
for (let i = 0; i < 620; i++) add(day(8, 23), pick(people), pick(shops), 1000 + rnd() ** 2 * 24000, 0, "обычная покупка", "card");
for (let i = 0; i < 170; i++) { const [a, b] = [pick(people), pick(people)]; if (a !== b) add(day(8, 23), a, b, 2000 + rnd() ** 2 * 38000, 0, "перевод знакомому"); }
for (let i = 0; i < 12; i++) add(day(0, 4), pick(people), pick(shops), int(20, 90) * 100, 0, "ночная покупка", "card");

// Мошеннические сценарии. Задержки и доли нарочно разные
const chain = (hops: number, gap: [number, number], keep: [number, number], sum: number, story: string) => {
  const p = take(hops + 1); let t = day(10, 16), m = sum;
  for (let i = 0; i < hops; i++) { add(t, p[i], p[i + 1], m, 1, story, i === hops - 1 && rnd() < 0.4 ? "atm" : undefined); t += int(...gap) * MIN; m *= (int(...keep)) / 100; }
};
for (let i = 0; i < 4; i++) chain(int(3, 5), [8, 45], [93, 98], int(250, 900) * 1000, "быстрая цепочка посредников");
for (let i = 0; i < 3; i++) chain(int(3, 4), [130, 300], [93, 98], int(250, 700) * 1000, "медленная цепочка: паузы в несколько часов");
for (let i = 0; i < 2; i++) chain(4, [10, 40], [68, 78], int(300, 600) * 1000, "цепочка с большой долей посредников");
chain(4, [8, 30], [94, 98], 38000, "цепочка на небольшую сумму");
for (let i = 0; i < 2; i++) { const p = take(int(3, 5)); let t = day(9, 12), m = int(200, 500) * 1000; p.forEach((x, k) => { add(t, x, p[(k + 1) % p.length], m, 1, "деньги по кругу"); t += int(30, 200) * MIN; m *= 0.985; }); }
for (const slow of [false, false, true]) {
  const [src, head, a, b, c, end] = take(6), t = day(10, 14), sum = int(400, 900) * 1000, story = slow ? "разделили и собрали на следующий день" : "разделили и собрали";
  add(t, src, head, sum, 1, story);
  [a, b, c].forEach((x, k) => { const part = (sum * 0.96) / 3, out = t + int(8, 40) * MIN + k * MIN; add(out, head, x, part, 1, story); add(out + (slow ? 20 * HOUR : int(10, 45) * MIN), x, end, part * 0.96, 1, story); });
}
for (const n of [9, 11, 5, 4]) {
  const [collector, end, ...payers] = take(n + 2), t = day(9, 12), story = n > 5 ? "сборный счёт" : "сборный счёт: мало плательщиков"; let sum = 0;
  payers.forEach((p, i) => { const m = int(15, 45) * 1000; sum += m; add(t + i * int(20, 90) * MIN, p, collector, m, 1, story); });
  add(t + 20 * HOUR, collector, end, sum * 0.95, 1, story);
}
for (const share of [0.99, 0.985, 0.94]) { const [a, b] = take(2), t = day(10, 14); for (let i = 0; i < 4; i++) add(t + i * int(15, 50) * MIN, a, b, 200000 * share + int(0, 9) * 100, 1, share > 0.98 ? "дробление под порог" : "дробление с большим запасом до порога"); }
for (const night of [true, true, false]) { const [a, ...to] = take(6), t = night ? START + int(3, 25) * DAY + int(1, 3) * HOUR : day(12, 16); to.forEach((x, i) => add(t + i * 3 * MIN, a, x, int(30, 95) * 1000, 1, night ? "взломанный счёт ночью" : "взломанный счёт днём")); }
for (let i = 0; i < 2; i++) { const [a] = take(1), t = day(10, 18); add(t, a, pick(shops), int(20, 60) * 100, 1, "копия карты в другом городе", "card", "Астана"); add(t + int(15, 50) * MIN, a, pick(shops), int(50, 200) * 100, 1, "копия карты в другом городе", "card", "Шымкент"); }
for (let i = 0; i < 4; i++) { const [a, b] = take(2); add(day(), a, b, int(150, 800) * 1000, 1, "обманом уговорили перевести крупную сумму"); }

// Честные случаи, похожие на мошенничество
for (let i = 0; i < 5; i++) { const [a, b] = take(2); add(day(), a, b, int(500, 4000) * 1000, 0, "покупка машины у частного продавца"); }
for (let i = 0; i < 2; i++) { const [boss, ...staff] = take(14), t = day(11, 15); age.set(boss, 1800); staff.forEach((x, k) => add(t + k * MIN, boss, x, int(180, 420) * 1000, 0, "зарплата сотрудникам")); }
for (const n of [8, 7]) { const [mom, shop, ...parents] = take(n + 2), t = day(9, 12); parents.forEach((p, i) => add(t + i * int(20, 70) * MIN, p, mom, 15000, 0, "родители собрали на экскурсию")); add(t + 22 * HOUR, mom, shop, 15000 * n, 0, "родители собрали на экскурсию"); }
{ const [a, b] = take(2), t = day(10, 12); for (let i = 0; i < 3; i++) add(t + i * 5 * HOUR, a, b, 99000, 0, "оплата ремонта частями из-за лимита карты"); }
{ const [a, b, c, d] = take(4), t = day(10, 14); add(t, a, b, 180000, 0, "родные передали деньги на лечение"); add(t + 25 * MIN, b, c, 180000, 0, "родные передали деньги на лечение"); add(t + 50 * MIN, c, d, 175000, 0, "родные передали деньги на лечение"); }
for (let i = 0; i < 2; i++) { const [a] = take(1), t = day(8, 10); add(t, a, pick(shops), 4500, 0, "перелёт в другой город", "card", "Астана"); add(t + 4 * HOUR, a, pick(shops), 6200, 0, "перелёт в другой город", "card", "Алматы"); }

rows.sort((a, b) => a.time - b.time);
const HEAD = "transaction_id,timestamp,sender_account,receiver_account,amount,channel,city,sender_account_age_days,is_fraud,scenario";
writeFileSync("data/labeled.csv", [HEAD, ...rows.map((r, i) => [`L${pad(i + 1, 5)}`, stamp(r.time), r.from, r.to, r.amount, r.channel, r.city, age.get(r.from) ?? 1500, r.fraud, r.story].join(","))].join("\n") + "\n");

// Крипто-переводы: часть похожа на операции из демо-файла, остальные ни с чем не связаны
const demo = analyze(parseTransactions(readFileSync("data/transactions.csv", "utf8")).txs), tx = (id: string) => demo.txById.get(id)!;
const moves: { time: number; from: string; to: string; amount: number }[] = [], W = (n: number) => `WALLET-${pad(n, 3)}`;
const buy = (id: string, wallet: string) => { const t = tx(id); moves.push({ time: t.time + int(6, 40) * MIN, from: "", to: wallet, amount: Math.round(t.amount * (1 - int(5, 25) / 1000)) }); };
const of = (kind: string) => demo.schemes.filter((s) => s.kind === kind), last = (s: { txIds: string[] }) => s.txIds.at(-1)!;
of("structuring")[0].txIds.slice(0, 4).forEach((id) => buy(id, W(1)));
of("chain").slice(0, 3).forEach((s) => buy(last(s), W(2)));
of("fanin").slice(0, 2).forEach((s, i) => buy(last(s), W(3 + i)));
of("burst")[0].txIds.slice(0, 2).forEach((id) => buy(id, W(5)));
const sumOf = (w: string) => moves.filter((m) => m.to === w), end = (w: string) => Math.max(...sumOf(w).map((m) => m.time));
for (const [w, to] of [[W(1), W(6)], [W(2), W(6)], [W(3), W(7)]]) moves.push({ time: end(w) + int(2, 9) * HOUR, from: w, to, amount: Math.round(sumOf(w).reduce((n, m) => n + m.amount, 0) * 0.97) });
for (let i = 0; i < 28; i++) moves.push({ time: Date.UTC(2026, 10, int(1, 29), int(7, 23), int(0, 59), int(0, 59)), from: "", to: W(int(8, 22)), amount: int(30, 4000) * 100 + int(0, 99) });
moves.sort((a, b) => a.time - b.time);
writeFileSync("data/crypto.csv", ["transfer_id,timestamp,from_wallet,to_wallet,amount_kzt", ...moves.map((m, i) => `C${pad(i + 1, 4)},${stamp(m.time)},${m.from},${m.to},${m.amount}`)].join("\n") + "\n");
console.log(`data/labeled.csv: ${rows.length} операций, из них мошеннических ${rows.filter((r) => r.fraud).length}. data/crypto.csv: ${moves.length} переводов.`);
