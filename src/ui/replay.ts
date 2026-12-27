/** Расписание повтора: когда по какой нитке пойдут деньги. Порядок настоящий, паузы между переводами сжаты. */
export interface Hop { from: string; to: string; time: number }
/** Секунд на один перевод и пауза между соседними */
export const TRAVEL = 1.1, GAP = 0.22;
const LONGEST = 14;

export function schedule(hops: Hop[]): { start: number[]; travel: number; total: number } {
  const start: number[] = [];
  hops.forEach((h, i) => {
    // Счёт отправляет деньги только после того, как получил предыдущие
    let at = i ? start[i - 1] + GAP : 0;
    for (let k = 0; k < i; k++) if (hops[k].to === h.from) at = Math.max(at, start[k] + TRAVEL);
    start.push(at);
  });
  const total = Math.max(0, ...start) + TRAVEL, k = Math.min(1, LONGEST / total);
  return { start: start.map((s) => s * k), travel: TRAVEL * k, total: total * k };
}
