export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;

export const money = (n: number) =>
  `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0")}\u00a0₸`;

export const plural = (n: number, one: string, few: string, many: string) => {
  const a = Math.abs(n) % 100, b = a % 10;
  return a > 10 && a < 20 ? many : b === 1 ? one : b >= 2 && b <= 4 ? few : many;
};

export const count = (n: number, one: string, few: string, many: string) => `${n}\u00a0${plural(n, one, few, many)}`;

export const duration = (ms: number) => {
  const m = Math.max(1, Math.round(ms / MINUTE));
  if (m < 60) return `${m}\u00a0мин`;
  const h = Math.floor(m / 60), rest = m % 60;
  return rest ? `${h}\u00a0ч ${rest}\u00a0мин` : `${h}\u00a0ч`;
};

export const clock = (timestamp: string) => timestamp.slice(11, 16);
export const dayMonth = (timestamp: string) => `${timestamp.slice(8, 10)}.${timestamp.slice(5, 7)}`;
