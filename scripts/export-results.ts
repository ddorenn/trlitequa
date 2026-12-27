/** npm run results [файл.csv]: считает оценки тем же кодом, что и сайт, и пишет results.csv. */
import { readFileSync, writeFileSync } from "node:fs";
import { analyze } from "../src/core/analyze";
import { parseTransactions } from "../src/core/csv";
import { resultsCsv } from "../src/core/export";

const path = process.argv[2] ?? "data/transactions.csv";
const parsed = parseTransactions(readFileSync(path, "utf8"));
if (parsed.error) { console.error(parsed.error); process.exit(1); }
const result = analyze(parsed.txs);
writeFileSync("results.csv", resultsCsv(result, parsed.txs.map((t) => t.id)));

const scores = [...result.txScores.values()];
console.log(`Операций: ${scores.length}, пропущено строк: ${parsed.skipped.length}`);
console.log(`Высокий риск: ${scores.filter((s) => s.level === "high").length}, средний: ${scores.filter((s) => s.level === "medium").length}`);
console.log(`Схем: ${result.schemes.length}. Файл results.csv сохранён.`);
if (process.argv.includes("-v")) {
  for (const s of result.schemes) console.log(s.score, s.kind, s.txIds.length, s.summary);
  for (const t of result.txs) { const s = result.txScores.get(t.id)!; if (s.level === "medium") console.log(t.id, s.score, t.from, t.to, t.amount, s.reasons.join(" | ")); }
}
