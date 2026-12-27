import type { Finding, Level, Score } from "./types";

export const HIGH = 70;
export const MEDIUM = 40;
/** Выше этого слабые признаки без сильного подняться не могут */
const WEAK_CAP = 65;
const BASE = 0.03;

export const levelOf = (score: number): Level => (score >= HIGH ? "high" : score >= MEDIUM ? "medium" : "low");

/**
 * Складывает признаки так, что каждый новый добавляет всё меньше, а сумма не превышает 100:
 * риск = 1 − (1 − w1)(1 − w2)…
 */
export function combine(findings: Finding[], calm: string): Score {
  // Одно и то же правило считаем один раз, по самому сильному срабатыванию
  const byRule = new Map<string, Finding>();
  for (const f of findings) {
    const old = byRule.get(f.rule);
    if (!old || f.weight > old.weight) byRule.set(f.rule, f);
  }
  const list = [...byRule.values()].sort((a, b) => b.weight - a.weight);
  let score = Math.round(100 * (1 - list.reduce((rest, f) => rest * (1 - f.weight), 1 - BASE)));
  if (!list.some((f) => f.strong)) score = Math.min(score, WEAK_CAP);
  // Ночная серия уже говорит о времени, второй раз не повторяем
  const reasons = list.filter((f) => f.rule !== "night" || !byRule.has("burst")).slice(0, 3).map((f) => f.text);
  return { score, level: levelOf(score), findings: list, reasons: reasons.length ? reasons : [calm] };
}
