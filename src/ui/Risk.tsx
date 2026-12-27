import type { Score } from "../core/types";
import { LEVEL } from "./labels";

/** Оценка всегда идёт с подписью, чтобы уровень был понятен и без цвета. */
export function Risk({ score, big }: { score: Pick<Score, "score" | "level">; big?: boolean }) {
  return (
    <span className={`risk ${score.level} ${big ? "big" : ""}`}>
      <b>{score.score}</b>
      <span>{big ? `${LEVEL[score.level]} риск` : LEVEL[score.level]}</span>
    </span>
  );
}
