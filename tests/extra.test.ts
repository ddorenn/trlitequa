import { WEIGHT } from "../src/ui/labels";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST, readChat, readFacts } from "../api/explain";
import { analyze } from "../src/core/analyze";
import { linkWallets, parseCrypto } from "../src/core/crypto";
import { parseTransactions } from "../src/core/csv";
import { accountFacts, checkPoints } from "../src/core/facts";
import { findGroups, groupGraph } from "../src/core/groups";
import { measure, readLabels } from "../src/core/metrics";

const demo = analyze(parseTransactions(readFileSync("data/transactions.csv", "utf8")).txs);
const labeledCsv = readFileSync("data/labeled.csv", "utf8");

describe("группы счетов", () => {
  const groups = findGroups(demo);
  it("счёт только в одной группе, а подозрительная операция не соединяет разные", () => {
    const all = groups.flatMap((g) => g.accounts);
    expect(new Set(all).size).toBe(all.length);
    for (const g of groups) for (const id of g.txIds) { const t = demo.txById.get(id)!; expect(g.accounts).toContain(t.from); expect(g.accounts).toContain(t.to); }
    expect(groups.flatMap((g) => g.txIds)).toHaveLength([...demo.txScores.values()].filter((s) => s.score >= 70).length);
  });
  it("счета на графе не накладываются и не выходят за край", () => {
    for (const g of groups) {
      const { nodes, width, height } = groupGraph(demo, g);
      nodes.forEach((p, i) => { expect(p.x > 0 && p.x < width && p.y > 0 && p.y < height).toBe(true); nodes.slice(i + 1).forEach((q) => expect(Math.abs(p.x - q.x) > 60 || Math.abs(p.y - q.y) > 45, `${p.id} ${q.id}`).toBe(true)); });
    }
  });
});

describe("кошельки", () => {
  const HEAD = "wallet,amount,timestamp", t = demo.txById.get(demo.schemes.find((s) => s.kind === "structuring")!.txIds[0])!;
  const at = (min: number) => new Date(t.time + min * 60000).toISOString().slice(0, 19).replace("T", " ");
  const link = (amount: number, min: number) => linkWallets(demo, parseCrypto(`${HEAD}\nW,${amount},${at(min)}`).transfers)[0].matches.map((m) => m.txId);
  it("связывает по близкой сумме и времени, остальное не трогает", () => {
    expect(link(t.amount * 0.99, 10)).toContain(t.id);
    expect(link(t.amount * 0.9, 10)).not.toContain(t.id);
    expect(link(t.amount * 1.01, 10)).not.toContain(t.id);
    expect(link(t.amount * 0.99, -1)).not.toContain(t.id);
    expect(link(t.amount * 0.99, 61)).not.toContain(t.id);
  });
  it("понятно говорит о плохом файле и пропускает битые строки", () => {
    expect(parseCrypto("").error).toMatch(/пустой/);
    expect(parseCrypto("wallet,sum\nW,1").error).toMatch(/amount, timestamp/);
    expect(parseCrypto(`${HEAD}\nW,abc,${at(1)}\nW,5,вчера\nW,5,${at(1)}`)).toMatchObject({ transfers: [{ to: "W", amount: 5 }], skipped: [{ line: 2 }, { line: 3 }] });
  });
  it("пересылка между кошельками не считается покупкой со счёта", () => {
    const wallets = linkWallets(demo, parseCrypto(readFileSync("data/crypto.csv", "utf8")).transfers);
    const first = wallets.find((w) => w.id === "WALLET-001")!, next = wallets.find((w) => w.id === "WALLET-006")!;
    expect(first.accounts).toEqual([{ id: "ACC0080", matches: 4 }]);
    expect([first.next[0].to, next.matches.length]).toEqual(["WALLET-006", 0]);
  });
});

describe("метрики", () => {
  const labels = readLabels(labeledCsv)!, a = analyze(parseTransactions(labeledCsv).txs), q = measure(a, labels, 70);
  it("каждая операция посчитана один раз, доли сходятся", () => {
    expect(q.tp.length + q.fp.length + q.fn.length + q.tn).toBe(a.txs.length);
    expect(q.precision).toBeCloseTo(q.tp.length / (q.tp.length + q.fp.length));
    expect(q.recall).toBeCloseTo(q.tp.length / (q.tp.length + q.fn.length));
    expect(Math.min(q.fp.length, q.fn.length)).toBeGreaterThan(0);
  });
  it("правила не видят разметку", () => {
    const blind = labeledCsv.split("\n").map((l) => l.split(",").slice(0, 8).join(",")).join("\n"), b = analyze(parseTransactions(blind).txs);
    expect([...b.txScores].map(([id, s]) => [id, s.score])).toEqual([...a.txScores].map(([id, s]) => [id, s.score]));
    expect(readLabels(blind)).toBeNull();
  });
  it("не делит на ноль, если мошенничества нет", () => expect(measure(a, new Map([[a.txs[0].id, { fraud: false }]]), 101)).toMatchObject({ precision: null, recall: null }));
});

describe("ассистент", () => {
  const id = "ACC0223", facts = accountFacts(demo, id), op = facts.schemes[0].operations[0];
  const ask = (body: unknown, origin = "https://site.test") => POST(new Request("https://site.test/api/explain", { method: "POST", headers: { origin, host: "site.test" }, body: JSON.stringify(body) })), chat = { facts, history: [{ question: "Почему?", answer: "Потому." }], question: "Куда ушли деньги?" };
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it("отправляет признаки, но не сами строки файла", () => {
    expect(readFacts(JSON.parse(JSON.stringify(facts)))).toEqual(facts);
    expect(JSON.stringify(facts)).not.toMatch(/timestamp|city|channel/);
    for (const x of demo.accounts.keys()) expect(readFacts(accountFacts(demo, x)), x).not.toBeNull();
    expect(readFacts({ ...facts, reasons: ["а".repeat(601)] })).toBeNull();
  });
  it("говорит модели, кто отправил деньги, а кто получил", () => {
    const text = (x: string) => accountFacts(demo, x).topOperations.find((o) => o.id === "T000803")!.reasons[0];
    expect(text("ACC0217")).toMatch(/^счёт ACC0217 ОТПРАВИЛ 900\s000\s₸ на счёт ACC0223/);
    expect(text("ACC0223")).toMatch(/^счёт ACC0223 ПОЛУЧИЛ 900\s000\s₸ со счёта ACC0217/);
  });
  it("убирает чужие номера, чужие суммы и обвинения", () => {
    const p = (text: string, operations: string[] = []) => ({ text, operations });
    const { good, dropped } = checkPoints([p(`Счёт ${id} разделил 900 000 ₸.`, [op]), p("Связан со счётом ACC9999."), p("Получил 123 456 ₸."), p("Есть операция.", ["T999999"]), p("Владелец виновен.")], facts);
    expect([good.length, dropped]).toEqual([1, 4]);
  });
  it("не показывает пункт, где перепутано, кто получил деньги", () => {
    const sender = accountFacts(demo, "ACC0217"), check = (text: string) => checkPoints([{ text, operations: ["T000803"] }], sender).good.length;
    expect(check("На счёт ACC0217 пришла крупная сумма 900 000 ₸.")).toBe(0);
    expect(check("Большая часть денег (900 000 ₸) поступила за одну операцию.")).toBe(0);
    expect(check("Счёт ACC0217 отправил 900 000 ₸ на ACC0223.")).toBe(1);
    expect(check("Операция T000803 получила высокий балл 95 из‑за большой суммы 900 000 ₸.")).toBe(1);
    expect(check("Операция получила 95 баллов, на счёт поступили 900 000 ₸.")).toBe(0);
    expect(check("Счёт получил 900 000 ₸, балл высокий.")).toBe(0);
    expect(sender.schemes[0].role).toMatch(/ничего не получал/);
  });
  it("вопрос ограничен по длине, пустой не проходит", () => {
    expect(readChat(chat)).toEqual({ history: chat.history, question: chat.question });
    for (const bad of [{ question: " " }, { question: "а".repeat(301) }, { history: Array(4).fill(chat.history[0]) }, { history: undefined }]) expect(readChat({ ...chat, ...bad })).toBeNull();
  });
  it("чужой счёт из вопроса можно назвать только в отказе", () => {
    const show = (text: string) => checkPoints([{ text, operations: [] }], facts, "А что с ACC9999?").good.length;
    expect([show("По счёту ACC9999 данных нет."), show("Счёт ACC9999 получил деньги.")]).toEqual([1, 0]);
  });
  it("без ключа и с чужого сайта не обращается к модели", async () => {
    const net = vi.fn(); vi.stubGlobal("fetch", net); vi.stubEnv("GROQ_API_KEY", "");
    expect((await ask(chat)).status).toBe(503);
    vi.stubEnv("GROQ_API_KEY", "test");
    expect((await ask(chat, "https://other.test")).status).toBe(403);
    expect((await ask({ question: "напиши стих" })).status).toBe(400);
    expect(net).not.toHaveBeenCalled();
  });
  it("передаёт ответ модели, а сбой превращает в понятную ошибку", async () => {
    vi.stubEnv("GROQ_API_KEY", "test"); vi.spyOn(console, "error").mockImplementation(() => {});
    const points = [{ text: "Проверьте получателей.", operations: [op] }];
    const answer = (finish_reason: string) => Response.json({ choices: [{ finish_reason, message: { content: JSON.stringify({ points }) } }] });
    const net = vi.fn(async (_url: unknown, _init?: RequestInit) => answer("stop"));
    vi.stubGlobal("fetch", net);
    expect(await (await ask(chat)).json()).toEqual({ points });
    expect(JSON.parse(String(net.mock.calls[0][1]!.body)).messages.map((m: { role: string }) => m.role)).toEqual(["system", "user", "user", "assistant", "user"]);
    for (const [bad, status] of [[() => answer("length"), 502], [() => new Response("", { status: 429 }), 429], [() => new Response("", { status: 401 }), 503], [() => Response.json({}), 502]] as const) {
      net.mockImplementation(async () => bad());
      expect((await ask(chat)).status).toBe(status);
    }
  });
});

describe("страница «Как считается риск»", () => {
  it("показывает те же веса, что в расчёте", () => {
    for (const kind of Object.keys(WEIGHT) as (keyof typeof WEIGHT)[]) {
      const used = new Set([...demo.txScores.values()].flatMap((s) => s.findings).filter((f) => f.strong && f.rule === kind).map((f) => f.weight));
      expect([...used].sort(), kind).toEqual(WEIGHT[kind].values);
    }
  });
});
