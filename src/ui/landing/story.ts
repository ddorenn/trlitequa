/** История на титульной странице: факты из демо-файла и расписание сцен. Время сцен считаем в высотах экрана. */
export type Point = [number, number];

export const OPERATIONS = 1000;
/** Четыре перевода одной цепочки. Совпадение с расчётом проверяет tests/landing.test.ts */
export const HOPS = [
  { id: "T000433", from: "ACC0214", to: "ACC0127", amount: 752000, time: "14:12", text: "Мошенник выманил деньги у человека в Астане и спешит замести следы." },
  { id: "T000435", from: "ACC0127", to: "ACC0108", amount: 709600, time: "14:37", text: "Через 25 минут он пересылает их дальше. Новый счёт, новая маскировка." },
  { id: "T000437", from: "ACC0108", to: "ACC0216", amount: 691800, time: "15:14", text: "Ещё через 37 минут деньги снова уходят, уже из Алматы." },
  { id: "T000438", from: "ACC0216", to: "ACC0060", amount: 679500, time: "15:30", text: "Проходит 16 минут, и он уже у банкомата в Актобе." },
];
export const SCORED_TX = "T000435", SCORE = 96;
export const REASONS = [
  "2-й шаг цепочки: счёт переслал 94% денег через 25\u00a0мин после получения",
  "сумма в 71\u00a0раз выше обычной по файлу (10\u00a0000\u00a0₸)",
  "счёту всего 17\u00a0дней, а сумма уже крупная",
];

/** Сцены: начало и конец. От 0 до 1 титул, дальше закреплённый экран, после PIN_END снова обычная прокрутка. */
export const HOP_START = 1.05, HOP_LENGTH = 0.75;
export const FIELD = [4.2, 5.6] as const, FOUND = [5.75, 7.35] as const, HUMAN = [7.45, 8.5] as const;
export const PIN_END = 8.5, END = PIN_END + 1;
/** Где остановиться, если анимации отключены */
export const STILLS = [0, 1.67, 2.42, 3.17, 3.92, 5, 7.1, 8.2];

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
export const ramp = (v: number, a: number, b: number) => smooth((v - a) / (b - a));

export const hopRange = (i: number) => [HOP_START + i * HOP_LENGTH, HOP_START + (i + 1) * HOP_LENGTH] as const;

/** Сколько переводов пройдено: 1,5 значит середина второго. У каждого счёта короткая остановка. */
export function hopProgress(v: number) {
  let done = 0;
  for (let i = 0; i < HOPS.length; i++) { const [a, b] = hopRange(i); done += ramp(v, a, b - 0.12); }
  return done;
}

/** Положение подписи: -1 ещё не появилась, 0 на месте, 1 уже ушла. */
export function visibility(v: number, from: number, to: number, edge = 0.12) {
  return ramp(v, from, from + edge) - 1 + ramp(v, to - edge, to);
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export type ColorKeys = [at: number, hex: string][];
export function mixColor(keys: ColorKeys, v: number) {
  let i = 0;
  while (i < keys.length - 2 && v > keys[i + 1][0]) i++;
  const [a, from] = keys[i], [b, to] = keys[i + 1], t = clamp((v - a) / (b - a)), x = rgb(from), y = rgb(to);
  return `rgb(${x.map((c, k) => Math.round(lerp(c, y[k], t))).join(",")})`;
}

const dist = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const length = (pts: Point[]) => pts.slice(1).reduce((s, p, i) => s + dist(pts[i], p), 0);

/** Кусок ломаной от a до b, расстояния вдоль линии. */
export function slice(pts: Point[], a: number, b: number): Point[] {
  const out: Point[] = [];
  let walked = 0;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], d = dist(p, q);
    const point = (s: number): Point => [lerp(p[0], q[0], (s - walked) / d), lerp(p[1], q[1], (s - walked) / d)];
    if (d > 0 && walked + d >= a && walked <= b) {
      if (!out.length) out.push(point(Math.max(a, walked)));
      if (walked + d > a) out.push(walked + d <= b ? q : point(b));
    }
    walked += d;
    if (walked >= b) break;
  }
  return out;
}

/** Срезает углы ломаной под 45°, как на схеме метро. */
export function bevel(pts: Point[], r: number): Point[] {
  const toward = (p: Point, q: Point): Point => { const d = dist(p, q) || 1, k = Math.min(r, d / 2) / d; return [lerp(p[0], q[0], k), lerp(p[1], q[1], k)]; };
  return pts.flatMap((p, i) => (i === 0 || i === pts.length - 1 ? [p] : [toward(p, pts[i - 1]), toward(p, pts[i + 1])]));
}
