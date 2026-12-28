/** Метрики качества: сравниваем оценки правил с разметкой из файла. Сами правила разметку не видят. */
import { parseTransactions, splitCsv } from "./csv";
import { HIGH, MEDIUM } from "./score";
import type { Analysis } from "./types";

export interface Label { fraud: boolean; /** Что это было на самом деле, если в файле написано */ story?: string }
const COLUMNS = ["is_fraud", "is_suspicious", "fraud", "label"], YES = ["1", "true", "yes", "да"], NO = ["0", "false", "no", "нет"];

/** null, если колонки с разметкой нет. Строки без понятной метки в расчёт не входят. */
export function readLabels(raw: string): Map<string, Label> | null {
  const text = raw.replace(/^\uFEFF/, ""), header = text.slice(0, text.search(/\r?\n|$/));
  const delimiter = [",", ";", "\t"].sort((a, b) => header.split(b).length - header.split(a).length)[0];
  const rows = splitCsv(text, delimiter), names = (rows[0]?.cells ?? []).map((c) => c.trim().toLowerCase());
  const column = COLUMNS.map((c) => names.indexOf(c)).find((i) => i >= 0), id = names.indexOf("transaction_id"), story = names.indexOf("scenario");
  if (column === undefined || id < 0) return null;
  const bad = new Set(parseTransactions(raw).skipped.map((s) => s.line)), labels = new Map<string, Label>();
  for (const { line, cells } of rows.slice(1)) {
    const v = (cells[column] ?? "").trim().toLowerCase();
    if (!bad.has(line) && (YES.includes(v) || NO.includes(v))) labels.set(cells[id].trim(), { fraud: YES.includes(v), story: cells[story]?.trim() || undefined });
  }
  return labels.size ? labels : null;
}

export interface Quality { threshold: number; tp: string[]; fp: string[]; fn: string[]; tn: number; /** null, если делить не на что */ precision: number | null; recall: number | null }

export function measure(a: Analysis, labels: Map<string, Label>, threshold: number): Quality {
  const q: Quality = { threshold, tp: [], fp: [], fn: [], tn: 0, precision: null, recall: null };
  for (const t of a.txs) {
    const label = labels.get(t.id);
    if (!label) continue;
    const caught = a.txScores.get(t.id)!.score >= threshold;
    if (caught) (label.fraud ? q.tp : q.fp).push(t.id); else if (label.fraud) q.fn.push(t.id); else q.tn++;
  }
  if (q.tp.length + q.fp.length) q.precision = q.tp.length / (q.tp.length + q.fp.length);
  if (q.tp.length + q.fn.length) q.recall = q.tp.length / (q.tp.length + q.fn.length);
  return q;
}
export const THRESHOLDS = [HIGH, MEDIUM];
