/** Вечерний город: силуэты для титула и для пути по трём городам. Все контуры собираются один раз на размер экрана. */
import { type Point } from "./story";

export function random(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
}
export interface Skyline { body: Path2D; windows: Path2D; lamps: Point[]; roofs: { x: number; top: number; flat: boolean }[] }

interface Options { from: number; to: number; base: number; height: (x: number) => number; width: number; seed: number; depth: number; pane: number; lit?: number; dark?: number }
/** Дома вплотную друг к другу. base это низ, height возвращает среднюю высоту в точке. Левее dark окна не горят: там текст. */
export function skyline({ from, to, base, height, width, seed, depth, pane, lit = 0.17, dark = -Infinity }: Options): Skyline {
  const next = random(seed), body = new Path2D(), windows = new Path2D(), lamps: Point[] = [], roofs: Skyline["roofs"] = [];
  for (let x = from; x < to;) {
    const w = width * (0.55 + next() * 0.9), h = height(x + w / 2) * (0.55 + next() * 0.75), top = base - h, kind = next();
    body.rect(x, top, w + 1, h + depth);
    if (kind < 0.16) { body.moveTo(x, top); body.lineTo(x + w / 2, top - w * 0.38); body.lineTo(x + w, top); }
    else if (kind < 0.3) body.rect(x + w * 0.2, top - h * 0.09, w * 0.6, h * 0.1);
    else if (kind < 0.42) { body.rect(x + w * 0.48, top - h * 0.24, Math.max(1.5, w * 0.035), h * 0.25); lamps.push([x + w * 0.5, top - h * 0.24]); }
    roofs.push({ x: x + w / 2, top, flat: kind >= 0.42 });
    const step = pane * 2.6;
    for (let wx = x + pane * 1.5; wx < x + w - pane * 1.6; wx += step) for (let wy = top + pane * 2; wy < base; wy += step * 1.15) if (next() < lit && wx > dark) windows.rect(wx, wy, pane, pane * 1.35);
    x += w;
  }
  return { body, windows, lamps, roofs };
}

/** Горный хребет ломаной линией */
export function ridge(from: number, to: number, base: number, height: (x: number) => number, step: number, seed: number, depth: number) {
  const next = random(seed), path = new Path2D(), snow = new Path2D();
  path.moveTo(from, base + depth);
  let up = true;
  for (let x = from; x <= to + step; x += step * (0.6 + next() * 0.8)) {
    const h = height(x) * (up ? 0.8 + next() * 0.4 : 0.42 + next() * 0.2), y = base - h;
    path.lineTo(x, y);
    if (up && h > 4) { const s = h * 0.24; snow.moveTo(x, y); snow.lineTo(x + s * 1.0, y + s * 0.95); snow.lineTo(x + s * 0.3, y + s * 0.62); snow.lineTo(x - s * 0.1, y + s * 1.15); snow.lineTo(x - s * 0.55, y + s * 0.6); snow.closePath(); }
    up = !up;
  }
  path.lineTo(to + step * 2, base + depth); path.closePath();
  return { path, snow };
}

/** Башня с шаром, шатёр и водонапорная башня: приметы Астаны и Актобе */
export function landmarks(base: number, u: number, x: { tower: number; tent: number; water: number }) {
  const p = new Path2D();
  p.moveTo(x.tower - u * 0.09, base); p.lineTo(x.tower - u * 0.035, base - u * 0.62); p.lineTo(x.tower - u * 0.15, base - u * 0.9); p.lineTo(x.tower + u * 0.15, base - u * 0.9); p.lineTo(x.tower + u * 0.035, base - u * 0.62); p.lineTo(x.tower + u * 0.09, base); p.closePath();
  p.moveTo(x.tower + u * 0.12, base - u * 0.93); p.arc(x.tower, base - u * 0.93, u * 0.12, 0, 7);
  p.moveTo(x.tent - u * 0.5, base); p.quadraticCurveTo(x.tent - u * 0.05, base - u * 0.2, x.tent + u * 0.08, base - u * 0.95); p.quadraticCurveTo(x.tent + u * 0.2, base - u * 0.2, x.tent + u * 0.5, base); p.closePath();
  p.rect(x.water - u * 0.04, base - u * 0.5, u * 0.08, u * 0.5); p.moveTo(x.water - u * 0.15, base - u * 0.75); p.lineTo(x.water + u * 0.15, base - u * 0.75); p.lineTo(x.water + u * 0.1, base - u * 0.48); p.lineTo(x.water - u * 0.1, base - u * 0.48); p.closePath();
  return p;
}
