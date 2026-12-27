import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyze } from "../src/core/analyze";
import { parseTransactions } from "../src/core/csv";
import { resultsCsv } from "../src/core/export";

const HEAD = "transaction_id,timestamp,sender_account,receiver_account,amount,channel,city,sender_account_age_days";
const demo = readFileSync("data/transactions.csv", "utf8");

/** Новый файл: спокойный фон из 200 операций плюс проверяемые строки. */
function withBackground(rows: string[]) {
  const calm = Array.from({ length: 200 }, (_, i) => {
    const day = String(1 + (i % 28)).padStart(2, "0"), hour = String(8 + (i % 12)).padStart(2, "0");
    return `B${i},2027-02-${day} ${hour}:${String((i * 7) % 60).padStart(2, "0")}:00,P${i % 40},P${(i * 7 + 3) % 40},${5000 + (i % 9) * 1500},mobile,Алматы,900`;
  });
  const parsed = parseTransactions([HEAD, ...calm, ...rows].join("\n"));
  expect(parsed.skipped).toEqual([]);
  return analyze(parsed.txs);
}
const row = (id: string, time: string, from: string, to: string, amount: number, extra = "mobile,Алматы,900") => `${id},2027-02-10 ${time}:00,${from},${to},${amount},${extra}`;
const high = (a: ReturnType<typeof analyze>) => a.txs.filter((t) => a.txScores.get(t.id)!.score >= 70).map((t) => t.id).sort();

describe("схемы на новых данных", () => {
  it("спокойный файл не даёт тревог", () => expect(high(withBackground([]))).toEqual([]));
  it("находит цепочку", () => {
    const a = withBackground([row("X1", "12:00", "V", "M1", 500000), row("X2", "12:20", "M1", "M2", 480000), row("X3", "12:50", "M2", "M3", 460000)]);
    expect(high(a)).toEqual(["X1", "X2", "X3"]);
    expect(a.accounts.get("M1")!.score.score).toBeGreaterThan(a.accounts.get("V")!.score.score);
  });
  it("приметы посредника не дают риска обычному счёту", () => {
    const a = withBackground([]);
    for (const c of a.accounts.values()) expect(c.score.level).toBe("low");
  });
  it("находит круг и разделение", () => {
    expect(withBackground([row("X1", "10:00", "A", "B", 300000), row("X2", "12:00", "B", "C", 295000), row("X3", "15:00", "C", "A", 290000)]).schemes.map((s) => s.kind)).toEqual(["cycle"]);
    const split = withBackground([row("X1", "10:00", "A", "B", 600000), row("X2", "10:10", "B", "C", 290000), row("X3", "10:12", "B", "D", 295000), row("X4", "10:30", "C", "E", 280000), row("X5", "10:31", "D", "E", 285000)]);
    expect(high(split)).toEqual(["X1", "X2", "X3", "X4", "X5"]);
  });
  it("сбор без вывода денег не тревога, а с выводом тревога", () => {
    const pay = Array.from({ length: 8 }, (_, i) => row(`X${i}`, `1${i}:00`, `P${i}`, "S", 5000 + i * 3000));
    expect(high(withBackground(pay))).toEqual([]);
    expect(high(withBackground([...pay, row("X9", "19:00", "S", "Z", 120000)]))).toHaveLength(9);
  });
  it("карта в двух городах, а приложение нет", () => {
    const pair = (channel: string) => withBackground([row("X1", "12:00", "P1", "P2", 5000, `${channel},Актобе,900`), row("X2", "12:20", "P1", "P3", 5000, `${channel},Алматы,900`)]);
    expect(high(pair("card"))).toEqual(["X2"]);
    expect(high(pair("mobile"))).toEqual([]);
  });
});

describe("загрузка файла", () => {
  it("понятно сообщает о плохом файле", () => {
    expect(parseTransactions("").error).toMatch(/пустой/);
    expect(parseTransactions("a,b\n1,2").error).toMatch(/transaction_id/);
    expect(parseTransactions(HEAD).error).toBeTruthy();
  });
  it("пропускает битые строки и читает остальные", () => {
    const r = parseTransactions("\uFEFF" + [HEAD, row("X1", "12:00", "A", "B", 100), "X2,вчера,A,B,100,web,Алматы,1", row("X1", "12:00", "A", "B", 100), row("X3", "12:00", "A", "B", -5), "X4,2027"].join("\r\n"));
    expect(r.txs).toHaveLength(1);
    expect(r.skipped.map((s) => s.line)).toEqual([3, 4, 5, 6]);
  });
  it("понимает точку с запятой", () => expect(parseTransactions([HEAD, row("X1", "12:00", "A", "B", 100)].join("\n").replaceAll(",", ";")).txs).toHaveLength(1));
});

describe("демо-файл", () => {
  const parsed = parseTransactions(demo), a = analyze(parsed.txs);
  it("results.csv совпадает с текущими правилами", () => expect(readFileSync("results.csv", "utf8")).toBe(resultsCsv(a, parsed.txs.map((t) => t.id))));
  it("у каждой оценки 1–3 причины и верный диапазон", () => {
    expect(a.txScores.size).toBe(1000);
    for (const s of [...a.txScores.values(), ...[...a.accounts.values()].map((x) => x.score)]) {
      expect(s.score).toBeGreaterThanOrEqual(0); expect(s.score).toBeLessThanOrEqual(100);
      expect(s.reasons.length).toBeGreaterThanOrEqual(1); expect(s.reasons.length).toBeLessThanOrEqual(3);
      if (s.level === "high") expect(s.findings.some((f) => f.strong)).toBe(true);
    }
  });
});
