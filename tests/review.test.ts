import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyze } from "../src/core/analyze";
import { parseTransactions } from "../src/core/csv";
import { resultsCsv } from "../src/core/export";
import { decide, flaggedKeys, flaggedTx, noMarks, pack, unpack, verify } from "../src/ui/marks";
import { schedule, TRAVEL } from "../src/ui/replay";

const { txs } = parseTransactions(readFileSync("data/transactions.csv", "utf8")), a = analyze(txs), order = txs.map((t) => t.id);
const [s1, s2] = a.schemes, k1 = `scheme:${s1.id}`;

describe("решения аналитика", () => {
  it("два решения сразу не стоят, повторное нажатие снимает", () => {
    let m = decide(noMarks(), k1, "flagged");
    m = decide(m, k1, "cleared");
    expect([m.decisions.get(k1), flaggedKeys(m)]).toEqual(["cleared", []]);
    expect(decide(m, k1, "cleared").decisions.size).toBe(0);
  });
  it("в отчёт попадает только отмеченное, без повторов", () => {
    let m = decide(decide(noMarks(), k1, "flagged"), `tx:${s1.txIds[0]}`, "flagged");
    m = decide(m, `scheme:${s2.id}`, "cleared");
    expect(flaggedTx(m, a, order).sort()).toEqual([...s1.txIds].sort());
  });
  it("проверенным без причины не сделать, оценка не меняется", () => {
    const id = Object.keys(s1.roles)[0], before = resultsCsv(a, order), m = verify(noMarks(), id, " зарплата ");
    expect(m.verified.get(id)).toBe("зарплата");
    expect(verify(m, id, "  ").verified.size).toBe(0);
    expect(resultsCsv(a, order)).toBe(before);
  });
  it("переживает сохранение, читает старый формат и испорченную запись", () => {
    const m = verify(decide(noMarks(), k1, "cleared"), Object.keys(s1.roles)[0], "зарплата");
    expect(unpack(pack(m), a)).toEqual(m);
    expect(flaggedKeys(unpack(JSON.stringify([k1, "tx:нет такой"]), a))).toEqual([k1]);
    expect(unpack("{сломано", a)).toEqual(noMarks());
  });
});

describe("повтор переводов", () => {
  it("счёт отправляет деньги только после получения, порядок сохраняется", () => {
    for (const s of a.schemes) {
      const hops = s.txIds.map((id) => a.txById.get(id)!).sort((x, y) => x.time - y.time), p = schedule(hops);
      hops.forEach((h, i) => {
        if (i) expect(p.start[i]).toBeGreaterThan(p.start[i - 1]);
        hops.slice(0, i).forEach((g, k) => { if (g.to === h.from) expect(p.start[i]).toBeGreaterThanOrEqual(p.start[k] + p.travel - 1e-9); });
      });
      expect(p.total).toBeLessThanOrEqual(14.001);
    }
  });
  it("нитки от одного счёта идут одновременно", () => {
    const p = schedule([{ from: "A", to: "B", time: 1 }, { from: "A", to: "C", time: 2 }, { from: "A", to: "D", time: 3 }]);
    expect(p.start[2]).toBeLessThan(TRAVEL);
  });
});
