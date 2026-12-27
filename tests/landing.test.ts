import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyze } from "../src/core/analyze";
import { parseTransactions } from "../src/core/csv";
import { END, HOPS, OPERATIONS, REASONS, SCORE, SCORED_TX, hopProgress, mixColor, slice, visibility } from "../src/ui/landing/story";

const a = analyze(parseTransactions(readFileSync("data/transactions.csv", "utf8")).txs);

describe("титульная страница", () => {
  it("рассказывает о настоящей схеме из демо-файла", () => {
    const scheme = a.schemes.find((s) => s.txIds.includes(HOPS[0].id))!;
    expect(scheme.kind).toBe("chain");
    expect(scheme.txIds).toEqual(HOPS.map((h) => h.id));
    for (const h of HOPS) {
      const t = a.txById.get(h.id)!;
      expect([t.from, t.to, t.amount, t.timestamp.slice(11, 16)]).toEqual([h.from, h.to, h.amount, h.time]);
    }
    expect(a.txs.length).toBe(OPERATIONS);
  });
  it("показывает ту же оценку и причины, что и рабочий экран", () => {
    expect(a.txScores.get(SCORED_TX)!.score).toBe(SCORE);
    expect(a.txScores.get(SCORED_TX)!.reasons).toEqual(REASONS);
  });
  it("деньги идут только вперёд и доходят до конца", () => {
    let last = 0;
    for (let v = 0; v <= END; v += 0.01) { const p = hopProgress(v); expect(p).toBeGreaterThanOrEqual(last); last = p; }
    expect(last).toBe(HOPS.length);
  });
  it("вспомогательный счёт", () => {
    expect(mixColor([[0, "#000000"], [1, "#ffffff"]], 0.5)).toBe("rgb(128,128,128)");
    expect(slice([[0, 0], [10, 0], [10, 10]], 5, 15)).toEqual([[5, 0], [10, 0], [10, 5]]);
    expect(visibility(0.5, 1, 2)).toBe(-1);
    expect(visibility(1.5, 1, 2)).toBe(0);
    expect(visibility(2.5, 1, 2)).toBe(1);
  });
});
