import type { Analysis } from "./types";

/** results.csv для жюри. Порядок строк как в исходном файле. */
export function resultsCsv(analysis: Analysis, order: string[]) {
  return ["transaction_id,risk_score", ...order.map((id) => `${id},${analysis.txScores.get(id)!.score}`)].join("\n") + "\n";
}

const cell = (v: string | number) => {
  // Апостроф не даёт Excel принять текст за формулу
  const s = typeof v === "string" && /^[=+\-@]/.test(v) ? `'${v}` : String(v);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Отчёт по выбранным операциям. BOM нужен, чтобы Excel правильно показал кириллицу. */
export function reportCsv(a: Analysis, txIds: string[]) {
  const head = ["Операция", "Время", "Отправитель", "Получатель", "Сумма", "Канал", "Город", "Риск", "Причины"];
  const rows = txIds.map((id) => {
    const t = a.txById.get(id)!, s = a.txScores.get(id)!;
    return [t.id, t.timestamp, t.from, t.to, t.amount, t.channel, t.city, s.score, s.reasons.join("; ")];
  });
  return "\uFEFF" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\n") + "\n";
}
