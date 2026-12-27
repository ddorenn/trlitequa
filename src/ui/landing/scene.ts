/** Рисует путь денег на холсте. Вся картина зависит только от прокрутки и размеров экрана. */
import { money } from "../../core/format";
import {
  bevel, clamp, FIELD, FOUND, hopProgress, HOPS, length, lerp, mixColor, OPERATIONS, PIN_END, ramp, slice,
  type ColorKeys, type Point,
} from "./story";

const BACK: ColorKeys = [[0, "#143f48"], [0.55, "#143f48"], [0.98, "#b7c8cc"], [4.02, "#b7c8cc"], [4.3, "#dfe4e1"], [5.3, "#dfe4e1"], [5.55, "#10323a"], [6.72, "#10323a"], [6.92, "#3b5960"], [7.95, "#3b5960"], [8.4, "#dccfcc"]];
const LINE: ColorKeys = [[0, "#d98088"], [0.6, "#d98088"], [0.98, "#a8434f"], [4.05, "#a8434f"], [4.6, "#a3b1b2"], [5.35, "#a3b1b2"], [5.5, "#48636a"]];
const LIT: ColorKeys = [[5.4, "#e28d92"], [6.7, "#e28d92"], [6.95, "#eba6a8"], [7.95, "#eba6a8"], [8.4, "#a8434f"]];
const INK = "#10292e", LIGHT = "#edf3f1";

export const isDark = (v: number) => v < 0.78 || (v > 5.43 && v < 8.15);
export const background = (v: number) => mixColor(BACK, v);

/** Счета и путь между ними в условных единицах */
const NODES: Point[] = [[0, 0], [1000, 250], [1850, -150], [2650, 200], [3400, -50]];
const ROUTES: Point[][] = [
  [NODES[0], [450, 0], [700, 250], NODES[1]], [NODES[1], [1200, 250], [1600, -150], NODES[2]],
  [NODES[2], [2050, -150], [2400, 200], NODES[3]], [NODES[3], [2900, 200], [3150, -50], NODES[4]],
];
const ROUTE_LENGTH = ROUTES.map(length);
/** Высота, на которой цепочка теряется среди операций, доля экрана */
const FIELD_Y = 0.34;
const WIDTH = 3400, MIDDLE: Point = [1700, 50];

function random(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
}

/** Фон из 1000 операций между двумя сотнями счетов, в пикселях от центра экрана. Рисунок условный. */
function makeField(w: number, h: number) {
  const next = random(29), lines = new Path2D(), dots = new Path2D(), points: Point[] = [];
  const cols = Math.max(6, Math.round(Math.sqrt((200 * w) / h))), rows = Math.ceil(200 / cols), cw = (w * 1.12) / cols, ch = (h * 1.12) / rows;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) points.push([(x + 0.1 + next() * 0.8) * cw - w * 0.56, (y + 0.1 + next() * 0.8) * ch - h * 0.56]);
  for (const [x, y] of points) { dots.moveTo(x + 3.5, y); dots.arc(x, y, 3.5, 0, 7); }
  const near = points.map((p) => [...points].sort((a, b) => Math.hypot(a[0] - p[0], a[1] - p[1]) - Math.hypot(b[0] - p[0], b[1] - p[1])).slice(1, 13));
  for (let i = 0; i < OPERATIONS - HOPS.length; i++) {
    const k = Math.floor(next() * points.length), [ax, ay] = points[k], [bx, by] = near[k][Math.floor(next() * 12)];
    const dx = bx - ax, dy = by - ay, d = Math.min(Math.abs(dx), Math.abs(dy)), sx = Math.sign(dx), sy = Math.sign(dy);
    lines.moveTo(ax, ay);
    if (Math.abs(dx) > Math.abs(dy)) lines.lineTo(bx - sx * d, ay); else lines.lineTo(ax, by - sy * d);
    lines.lineTo(bx, by);
  }
  return { lines, dots };
}

export interface Frame {
  /** Плавная прокрутка для сцен и настоящая для частей, которые едут вместе со страницей */
  v: number; real: number;
  /** Сколько линии уже нарисовано на титуле, 0–1 */
  intro: number;
  /** Точка на последней букве названия, координаты экрана */
  letter: Point;
  button: { left: number; right: number; top: number; bottom: number };
  /** Сдвиг стрелки, которая бегает вокруг кнопки, в пикселях */
  orbit: number;
}

export function createScene(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d")!;
  let w = 0, h = 0, field = makeField(100, 100);

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    field = makeField(w, h);
  }
  const trace = (pts: Point[]) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); };
  function stroke(pts: Point[], color: string, width: number) {
    if (pts.length < 2) return;
    trace(pts); c.strokeStyle = color; c.lineWidth = width; c.stroke();
  }
  /** Наконечник в конце ломаной */
  function arrow(pts: Point[], color: string, size: number) {
    if (pts.length < 2) return;
    const [x, y] = pts.at(-1)!; let i = pts.length - 2;
    while (i > 0 && Math.hypot(x - pts[i][0], y - pts[i][1]) < 1) i--;
    c.save(); c.translate(x, y); c.rotate(Math.atan2(y - pts[i][1], x - pts[i][0]));
    trace([[size, 0], [-size * 0.5, -size * 0.85], [-size * 0.5, size * 0.85]]); c.closePath(); c.fillStyle = color; c.fill(); c.restore();
  }

  function draw({ v, real, intro, letter, button, orbit }: Frame) {
    const wide = w > 800, thick = clamp(w / 110, 7, 13), lane = w - Math.max(12, w * 0.022);
    const line = mixColor(LINE, v), lit = mixColor(LIT, v), back = background(v);
    c.lineJoin = "round"; c.lineCap = "round";
    c.fillStyle = back; c.fillRect(0, 0, w, h);

    // Камера: идёт за деньгами, отъезжает, потом показывает цепочку целиком
    const done = hopProgress(v), hop = Math.min(Math.floor(done), 3), part = done - hop;
    const head = slice(ROUTES[hop], 0, Math.max(0.01, part * ROUTE_LENGTH[hop])).at(-1)!;
    const near = clamp(Math.min(w / 1250, h / 900), 0.5, 1.15), far = (w * (wide ? 0.36 : 0.62)) / WIDTH, fit = (w * (wide ? 0.78 : 0.76)) / WIDTH;
    const out = ramp(v, FIELD[0] - 0.15, FIELD[0] + 0.55), into = ramp(v, FIELD[1] - 0.05, FOUND[0] + 0.3);
    const zoom = Math.exp(lerp(lerp(Math.log(near), Math.log(far), out), Math.log(fit), into));
    const cx = lerp(head[0], MIDDLE[0], out), cy = lerp(head[1] * 0.45, MIDDLE[1], out);
    const sx = w * lerp(wide ? 0.58 : 0.5, 0.5, out);
    const shift = real < 1 ? (1 - real) * h : real > PIN_END ? (PIN_END - real) * h : 0;
    const sy = h * lerp(lerp(wide ? 0.31 : 0.36, FIELD_Y, out), wide ? 0.27 : 0.2, into) + shift;
    const put = ([x, y]: Point): Point => [sx + (x - cx) * zoom, sy + (y - cy) * zoom];

    // Остальные операции
    const crowd = ramp(v, 0.9, 1.3) * lerp(0.3, 1, out) * lerp(1, 0.32, into) * (1 - ramp(v, PIN_END - 0.1, PIN_END + 0.25));
    if (crowd > 0.01) {
      const [mx, my] = put(MIDDLE), k = zoom / far;
      c.save(); c.globalAlpha = crowd; c.translate(mx, my + (0.5 - FIELD_Y) * h * (1 - into)); c.scale(k, k);
      c.strokeStyle = c.fillStyle = v > 5.4 ? "#48636a" : mixColor([[4, "#9db1b6"], [4.5, "#a3b1b2"]], v);
      c.lineWidth = lerp(3, 1.4, out) / k; c.stroke(field.lines); c.fill(field.dots); c.restore();
    }
    // Под текстом фон чистый
    const scrim = c.createLinearGradient(0, h * (wide ? 0.42 : 0.4), 0, h * (wide ? 0.68 : 0.58)), solid = ramp(v, 0.95, 1.1) * (v > PIN_END ? 0 : 1);
    if (solid > 0) {
      scrim.addColorStop(0, back.replace("rgb", "rgba").replace(")", ",0)")); scrim.addColorStop(1, back);
      c.globalAlpha = solid; c.fillStyle = scrim; c.fillRect(0, h * 0.4, w, h * 0.6); c.globalAlpha = 1;
    }

    const routes = ROUTES.map((r) => r.map(put)), nodes = NODES.map(put);
    const small = lerp(1, wide ? 0.42 : 0.5, out), body = thick * lerp(small, wide ? 0.85 : 0.7, into), R = lerp(lerp(clamp(w / 80, 11, 17), 4.5, out), wide ? 13 : 9, into);
    const inkFill = isDark(v) ? LIGHT : INK;

    // Линия от последней буквы названия к первому счёту
    if (real < 1.6) {
      const down = (1.93 - 1 - real) * h, first = nodes[0];
      const pts = bevel([letter, [lane, letter[1]], [lane, down], [first[0], down], first], Math.min(56, w * 0.07));
      const total = length(pts), reach = total * Math.max(intro * 0.86, ramp(real, 0, 0.7) * intro);
      const drawn = slice(pts, 0, reach);
      stroke(drawn, line, thick); if (reach < total - 2) arrow(drawn, line, thick * 1.7);
    }

    // Пройденный путь
    routes.forEach((r, i) => {
      if (i > hop) return;
      const total = length(r), gone = i < hop ? 1 : part, pts = slice(r, 0, total * gone);
      stroke(pts, line, body);
    });
    // Найденная цепочка загорается по порядку
    const glow = ramp(v, FOUND[0] + 0.05, FOUND[0] + 0.7) * 4;
    routes.forEach((r, i) => {
      const g = clamp(glow - i), total = length(r) - R * 2.1;
      if (g <= 0) return;
      const pts = slice(r, 0, total * g);
      stroke(pts, lit, body); arrow(pts, lit, body * 1.55);
    });

    // Счета
    c.textAlign = "center";
    nodes.forEach(([x, y], i) => {
      const size = i === 0 ? ramp(real, 0.55, 0.9) : ramp(done, i - 0.12, i);
      if (size <= 0) return;
      const found = clamp(i ? glow - i + 1 : glow * 6), edge = found > 0.5 ? lit : line;
      c.beginPath(); c.arc(x, y, R * size, 0, 7); c.fillStyle = into > 0.5 || out < 0.5 ? "#fff" : back; c.fill();
      c.lineWidth = R * 0.42; c.strokeStyle = edge; c.stroke();
      const label = Math.max((1 - ramp(v, 3.95, 4.15)) * ramp(size, 0.6, 1), into * found);
      if (label < 0.02) return;
      const below = i < 2 || i === 3, name = i < 4 ? HOPS[i].from : HOPS[3].to;
      c.globalAlpha = label; c.fillStyle = inkFill; c.font = `600 ${wide ? 17 : 13}px "Golos Text Variable", sans-serif`;
      c.fillText(name, x, y + (below ? R + (wide ? 30 : 24) : -R - (wide ? 18 : 13)));
      c.globalAlpha = 1;
    });

    // Стрелка с суммой во главе пути
    if (real > 0.9 && out < 0.3 && part > 0 && part < 1) {
      const pts = slice(routes[hop], 0, length(routes[hop]) * part), [x, y] = pts.at(-1)!, text = money(HOPS[hop].amount);
      const show = Math.min(ramp(part, 0.04, 0.16), 1 - ramp(part, 0.84, 0.96));
      arrow(pts, line, thick * 1.9 * show);
      c.globalAlpha = show; c.font = `600 ${wide ? 19 : 16}px "Golos Text Variable", sans-serif`;
      const tw = c.measureText(text).width + 28, up = wide ? 62 : 52;
      c.beginPath(); c.roundRect(x - tw / 2, y - up, tw, 36, 6); c.fillStyle = INK; c.fill();
      c.fillStyle = "#fff"; c.fillText(text, x, y - up + 25); c.globalAlpha = 1;
    }

    // Последний отрезок: к кнопке и вокруг неё
    if (real > PIN_END) {
      const gap = 12, l = button.left - gap, r = button.right + gap, t = button.top - gap, b = button.bottom + gap, m = (t + b) / 2;
      const last = nodes[4], from: Point = [last[0] + R, last[1]];
      const way = bevel([from, [Math.max(lane, from[0] + 1), last[1]], [Math.max(lane, from[0] + 1), m], [r, m]], Math.min(56, w * 0.07));
      const ring = bevel([[r, m], [r, b], [l, b], [l, t], [r, t], [r, m]], 14);
      const a = length(way), o = length(ring), go = (a + o) * ramp(v, PIN_END + 0.05, PIN_END + 0.97), full = go >= a + o - 1;
      const pts = slice(way, 0, Math.min(go, a));
      stroke(pts, lit, body);
      if (go > a) stroke(full ? [...ring, ring[1]] : slice(ring, 0, go - a), lit, 5);
      if (full) { const s = Math.max(1, orbit % o); arrow(slice(ring, 0, s), lit, 13); }
      else arrow(go > a ? slice(ring, 0, go - a) : pts, lit, go > a ? 13 : body * 1.7);
      // Счёт рисуем поверх начала отрезка
      c.beginPath(); c.arc(last[0], last[1], R, 0, 7); c.fillStyle = "#fff"; c.fill(); c.lineWidth = R * 0.42; c.strokeStyle = lit; c.stroke();
    }
  }
  return { resize, draw };
}
