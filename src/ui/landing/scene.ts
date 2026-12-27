/** Собирает кадр титульной страницы: город, путь денег, мошенник, свет TRACE. Кадр зависит от прокрутки, размеров экрана и времени. */
import { money } from "../../core/format";
import { landmarks, random, ridge, skyline } from "./city";
import {
  bevel, clamp, FIELD, FOUND, hopProgress, hopRange, HOPS, HUMAN, length, lerp, mixColor, OPERATIONS, PIN_END, ramp, slice,
  type ColorKeys, type Point,
} from "./story";
import { drawAtm, drawNotes, drawThief } from "./thief";

const H = HOPS.map((_, i) => hopRange(i)[0]);
/** Цвет сцен: верх неба, дымка у горизонта, земля. Астана холодная, Алматы сиреневая, Актобе степной. */
const keys = (hero: string, astana: string, almaty: string, aktobe: string, field: string, found: string, human: string, cta: string): ColorKeys => [
  [0, hero], [0.5, hero], [1, astana], [H[1] + 0.4, astana], [H[2] + 0.2, almaty], [H[3] - 0.15, almaty], [H[3] + 0.3, aktobe], [FIELD[0], aktobe], [FIELD[0] + 0.5, field], [FIELD[1], field],
  [FOUND[0] + 0.15, found], [FOUND[1], found], [HUMAN[0] + 0.2, human], [PIN_END + 0.1, human], [PIN_END + 0.55, cta]];
const SKY = keys("#1a2c48", "#1d3d55", "#3a3459", "#4d3d54", "#2a2d4a", "#0b1b27", "#24404c", "#e4d2c4");
const HAZE = keys("#c98d8c", "#7fa3a6", "#b98a9d", "#d8a97c", "#6a6288", "#1a4350", "#6d8f92", "#e2c2b6");
const GROUND = keys("#131c2e", "#142c3c", "#2a2340", "#3a2937", "#1f2138", "#0a1720", "#1b323c", "#dccfcc");
const LINE: ColorKeys = [[0, "#eaa593"], [4.1, "#f2c1a2"], [FIELD[0] + 0.5, "#77769a"], [FIELD[1], "#77769a"], [FOUND[0] + 0.1, "#3f5f6b"]];
const LIT: ColorKeys = [[0, "#f2a48f"], [PIN_END + 0.05, "#f2a48f"], [PIN_END + 0.5, "#a8434f"]];
const INK = "#10292e", LIGHT = "#f5efe6";

export const isDark = (v: number) => v < PIN_END + 0.3;
export const background = (v: number) => mixColor(GROUND, v);
const alpha = (rgb: string, a: number) => rgb.replace("rgb", "rgba").replace(")", `,${a})`);

/** Счета и путь между ними в условных единицах */
const NODES: Point[] = [[0, 0], [1000, 150], [1850, -70], [2650, 120], [3400, -30]];
const ROUTES: Point[][] = [
  [NODES[0], [500, 0], [650, 150], NODES[1]], [NODES[1], [1300, 150], [1520, -70], NODES[2]],
  [NODES[2], [2130, -70], [2320, 120], NODES[3]], [NODES[3], [2900, 120], [3050, -30], NODES[4]],
];
const ROUTE_LENGTH = ROUTES.map(length);
const WIDTH = 3400, MIDDLE: Point = [1700, 40];
/** Высота, на которой цепочка теряется среди операций, доля экрана */
const FIELD_Y = 0.3, SKY_SPEED = 0.6;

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

export interface Letter { char: string; x: number; y: number; width: number; height: number; dx: number; dy: number; turn: number }
export interface Frame {
  /** Плавная прокрутка для сцен и настоящая для частей, которые едут вместе со страницей */
  v: number; real: number;
  /** Сколько линии уже нарисовано на титуле, 0–1 */
  intro: number;
  /** Буквы названия: место в координатах страницы и сдвиг от мышки */
  letters: Letter[]; font: string; em: number;
  mouse: Point | null;
  button: { left: number; right: number; top: number; bottom: number };
  /** Сдвиг стрелки, которая бегает вокруг кнопки, в пикселях */
  orbit: number;
  /** Время в секундах. При отключённых анимациях всегда 0 */
  t: number;
}

export function createScene(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d")!;
  let w = 0, h = 0, near = 1, titleBase = 0;
  let world: ReturnType<typeof build>;
  const grain = makeGrain();

  function makeGrain() {
    const tile = document.createElement("canvas"); tile.width = tile.height = 160;
    const g = tile.getContext("2d")!, data = g.createImageData(160, 160), next = random(7);
    for (let i = 0; i < data.data.length; i += 4) { data.data[i] = data.data[i + 1] = data.data[i + 2] = next() * 255; data.data[i + 3] = 13; }
    g.putImageData(data, 0, 0);
    return c.createPattern(tile, "repeat")!;
  }

  function build() {
    const wide = w > 800, next = random(3), k = near * SKY_SPEED, span = WIDTH * k + w;
    const stars = Array.from({ length: Math.round((w * h) / 9000) }, () => [next() * w, next() * h * 0.5, 0.5 + next() * 1.1, next() * 6] as const);
    const u = Math.min(h * 0.3, w * 0.42), base = h * 0.64, focus = w * (wide ? 0.58 : 0.5);
    /** Место в слое города, которое окажется под героем, когда он дойдёт до точки x пути */
    const place = (x: number) => focus + x * k;
    const inAlmaty = (x: number) => Math.exp(-(((x - place(2280)) / (w * 0.3)) ** 2));
    const steppe = (x: number) => clamp((x - place(2650)) / (w * 0.25));
    return {
      wide, stars,
      field: makeField(w, h),
      hero: {
        back: ridge(-40, w + 40, titleBase + h * 0.04, (x) => h * (0.2 + 0.13 * Math.sin((x / w) * 3.4 + 0.5)), Math.max(46, w * 0.055), 11, h),
        front: ridge(-40, w + 40, titleBase + h * 0.09, (x) => h * (0.1 + 0.05 * Math.sin((x / w) * 5 + 2)), Math.max(34, w * 0.04), 19, h),
        middle: skyline({ from: -80, to: w + 80, base: titleBase + h * 0.2, height: () => h * 0.19, width: wide ? 74 : 44, seed: 5, depth: h, pane: wide ? 4 : 3, lit: 0.13 }),
        close: skyline({ from: -80, to: w + 80, base: h * 0.98, height: (x) => h * (0.13 + 0.05 * Math.sin((x / w) * 7)), width: wide ? 130 : 74, seed: 23, depth: h, pane: wide ? 6 : 4, lit: 0.12, dark: wide ? w * 0.5 : undefined }),
      },
      road: {
        peaks: ridge(0, span + w * 0.3, base, (x) => u * 1.45 * inAlmaty(x), Math.max(44, w * 0.05), 31, h),
        far: skyline({ from: -60, to: span + w * 0.3, base, height: (x) => u * lerp(0.72, 0.2, steppe(x)), width: wide ? 62 : 40, seed: 41, depth: h, pane: 3 }),
        marks: landmarks(base, u * 1.25, { tower: place(330), tent: place(1130), water: place(3330) }),
      },
    };
  }
  /** Нижний край названия нужен, чтобы дома чуть-чуть закрывали буквы */
  function resize(base: number) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight; titleBase = base;
    near = clamp(Math.min(w / 1250, h / 900), 0.5, 1.15);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    world = build();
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
  function glow(x: number, y: number, rx: number, ry: number, color: string, a: number) {
    if (a <= 0.004) return;
    c.save(); c.translate(x, y); c.scale(1, ry / rx);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, alpha(color, a)); g.addColorStop(1, alpha(color, 0));
    c.fillStyle = g; c.fillRect(-rx, -rx, rx * 2, rx * 2); c.restore();
  }
  function layer(dx: number, dy: number, paint: () => void) { c.save(); c.translate(dx, dy); paint(); c.restore(); }

  /** Титул: сумерки, горы, буквы за домами */
  function hero({ real, letters, font, mouse, t }: Frame) {
    const show = 1 - ramp(real, 0.72, 1); if (show <= 0) return;
    const mx = mouse ? mouse[0] / w - 0.5 : 0, my = mouse ? mouse[1] / h - 0.5 : 0, up = real * h, { hero: city, stars } = world;
    c.globalAlpha = show;
    for (const [x, y, r, p] of stars) { c.globalAlpha = show * (0.35 + 0.35 * Math.sin(t * 1.3 + p)) * (1 - y / (h * 0.55)); c.fillStyle = LIGHT; c.beginPath(); c.arc(x - mx * 6, y - up * 0.2, r, 0, 7); c.fill(); }
    c.globalAlpha = show;
    glow(w * 0.68 - mx * 10, titleBase - h * 0.04 - up * 0.3, w * 0.62, h * 0.42, "rgb(244,190,150)", 0.5);
    layer(-mx * 14, -up * 0.45 - my * 6, () => { c.fillStyle = "#6f6283"; c.fill(city.back.path); c.fillStyle = "rgba(240,205,190,.38)"; c.fill(city.back.snow); });
    layer(-mx * 24, -up * 0.6 - my * 9, () => { c.fillStyle = "#4e4a6d"; c.fill(city.front.path); });

    const top = letters[0].y - up, paint = c.createLinearGradient(0, top, 0, top + letters.at(-1)!.y - letters[0].y + letters[0].height);
    paint.addColorStop(0, "#fbf4e8"); paint.addColorStop(0.55, "#f6e2cf"); paint.addColorStop(1, "#eebfa6");
    c.font = font; c.textAlign = "left"; c.textBaseline = "alphabetic";
    const m = c.measureText("TE"), lift = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
    for (const l of letters) {
      c.save(); c.translate(l.x + l.width / 2 + l.dx, l.y + l.height / 2 - up + l.dy); c.rotate((l.turn * Math.PI) / 180);
      c.fillStyle = paint; c.translate(-l.width / 2, lift);
      c.fillText(l.char, 0, 0); c.restore();
    }
    // Туман медленно плывёт между буквами и домами
    for (let i = 0; i < 4; i++) glow(((i * 0.37 + t * 0.006 * (i % 2 ? 1 : -1) + 5) % 1.4 - 0.2) * w, titleBase + h * (0.02 + i * 0.035) - up * 0.8, w * 0.42, h * 0.09, "rgb(214,160,160)", 0.34);
    const lights = (s: typeof city.middle, body: string | CanvasGradient, pane: string) => {
      c.fillStyle = body; c.fill(s.body); c.fillStyle = pane; c.fill(s.windows);
      s.lamps.forEach(([x, y], i) => glow(x, y, 9, 9, "rgb(240,140,125)", 0.45 + 0.45 * Math.sin(t * 2.2 + i * 1.7)));
    };
    // Дома внизу тонут в вечерней дымке
    const dusk = c.createLinearGradient(0, titleBase, 0, titleBase + h * 0.42);
    dusk.addColorStop(0, "#2b2f4e"); dusk.addColorStop(0.5, "#4b4468"); dusk.addColorStop(1, "#8a6680");
    layer(-mx * 36, -up * 0.85 - my * 12, () => lights(city.middle, dusk, "rgba(247,206,150,.62)"));
    layer(-mx * 56, -up - my * 16, () => {
      const roof = [...city.close.roofs].filter((r) => r.flat).sort((a, b) => Math.abs(a.x - w * 0.66) - Math.abs(b.x - w * 0.66))[0];
      if (roof) drawThief(c, roof.x, roof.top + 1, clamp(h / 900, 0.6, 1.1) * (world.wide ? 0.56 : 0.44), { phase: 0, walk: 0, joy: 0, shock: 0, sad: 0, hat: 0, t });
      lights(city.close, "#131c2e", "rgba(247,206,150,.42)");
    });
    c.globalAlpha = 1;
  }

  /** Город за спиной героя по дороге */
  function road(v: number, cx: number, out: number, shift: number) {
    const show = ramp(v, 0.78, 1.05) * (1 - out); if (show <= 0) return;
    const { road: r } = world, sky = mixColor(HAZE, v), mix = (a: string, k: number) => { const [p, q] = [a, sky].map((s) => s.match(/\d+/g)!.map(Number)); return `rgb(${p.map((n, i) => Math.round(lerp(n, q[i], k))).join(",")})`; };
    const ground = mixColor(GROUND, v), x = -cx * near * SKY_SPEED;
    c.globalAlpha = show;
    layer(x * 0.8 - w * 0.02, shift * 0.6, () => { c.fillStyle = mix(ground, 0.5); c.fill(r.peaks.path); c.fillStyle = "rgba(255,240,230,.3)"; c.fill(r.peaks.snow); });
    layer(x, shift * 0.7, () => { c.fillStyle = mix(ground, 0.34); c.fill(r.marks); c.fillStyle = mix(ground, 0.24); c.fill(r.far.body); c.fillStyle = "rgba(250,214,160,.5)"; c.fill(r.far.windows); });
    c.globalAlpha = 1;
  }

  function draw(f: Frame) {
    const { v, real, intro, letters, button, orbit, t, em } = f, { wide, field } = world;
    const thick = clamp(w / 120, 7, 12), lane = w - Math.max(12, w * 0.022);
    const line = mixColor(LINE, v), lit = mixColor(LIT, v), ground = background(v);
    c.lineJoin = "round"; c.lineCap = "round";
    const sky = c.createLinearGradient(0, 0, 0, h), early = 1 - ramp(real, 0.4, 1), horizon = lerp(0.62, clamp((titleBase + h * 0.05) / h), early);
    sky.addColorStop(0, mixColor(SKY, v)); if (early > 0.02) sky.addColorStop(horizon * 0.55, mixColor([[0, "#565478"], [0.5, "#565478"], [1, mixHex(SKY, HAZE, v)]], v));
    sky.addColorStop(horizon, mixColor(HAZE, v)); sky.addColorStop(1, ground);
    c.fillStyle = sky; c.fillRect(0, 0, w, h);

    // Камера: идёт за деньгами, отъезжает, потом показывает цепочку целиком
    const done = hopProgress(v), hop = Math.min(Math.floor(done), 3), part = done - hop;
    const head = slice(ROUTES[hop], 0, Math.max(0.01, part * ROUTE_LENGTH[hop])).at(-1)!;
    const far = (w * (wide ? 0.36 : 0.62)) / WIDTH, fit = (w * (wide ? 0.78 : 0.76)) / WIDTH;
    const out = ramp(v, FIELD[0] + 0.05, FIELD[0] + 0.7), into = ramp(v, FIELD[1] - 0.05, FOUND[0] + 0.2);
    const zoom = Math.exp(lerp(lerp(Math.log(near), Math.log(far), out), Math.log(fit), into));
    const cx = lerp(head[0], MIDDLE[0], out), cy = lerp(head[1] * 0.45, MIDDLE[1], out);
    const sx = w * lerp(wide ? 0.58 : 0.5, 0.5, out);
    const shift = real < 1 ? (1 - real) * h : real > PIN_END ? (PIN_END - real) * h : 0;
    const sy = h * lerp(lerp(0.46, FIELD_Y, out), wide ? 0.21 : 0.17, into) + shift;
    const put = ([x, y]: Point): Point => [sx + (x - cx) * zoom, sy + (y - cy) * zoom];

    hero(f);
    road(v, cx, out, shift);

    // Остальные операции
    const crowd = out * lerp(0.75, 0.4, into) * (1 - ramp(v, PIN_END - 0.1, PIN_END + 0.25));
    if (crowd > 0.01) {
      const [mx, my] = put(MIDDLE), k = zoom / far;
      c.save(); c.globalAlpha = crowd; c.translate(mx, my + (0.5 - FIELD_Y) * h * (1 - into)); c.scale(k, k);
      c.strokeStyle = c.fillStyle = mixColor([[FIELD[1], "#77769a"], [FOUND[0] + 0.2, "#33596a"]], v);
      c.lineWidth = lerp(3, 1.3, out) / k; c.stroke(field.lines); c.fill(field.dots); c.restore();
    }
    // Под текстом фон чистый
    const solid = ramp(v, 0.95, 1.1) * (1 - ramp(real, PIN_END, PIN_END + 0.2));
    if (solid > 0) {
      const scrim = c.createLinearGradient(0, h * (wide ? 0.5 : 0.46), 0, h * (wide ? 0.72 : 0.62));
      scrim.addColorStop(0, alpha(ground, 0)); scrim.addColorStop(1, ground);
      c.globalAlpha = solid; c.fillStyle = scrim; c.fillRect(0, h * 0.4, w, h * 0.6); c.globalAlpha = 1;
    }

    const routes = ROUTES.map((r) => r.map(put)), nodes = NODES.map(put);
    const body = thick * lerp(lerp(1, wide ? 0.36 : 0.45, out), wide ? 0.85 : 0.7, into), R = lerp(lerp(clamp(w / 90, 10, 15), 4.5, out), wide ? 13 : 9, into);

    // Линия от последней буквы названия к первому счёту
    if (real < 1.6) {
      const e = letters.at(-1)!, from: Point = [e.x + e.width + e.dx - em * 0.03, e.y + e.height / 2 + e.dy - real * h];
      const down = (0.93 - real) * h, first = nodes[0];
      const pts = bevel([from, [lane, from[1]], [lane, down], [first[0], down], first], Math.min(56, w * 0.07));
      const total = length(pts), reach = total * Math.max(intro * 0.84, ramp(real, 0, 0.7) * intro), drawn = slice(pts, 0, reach);
      stroke(drawn, line, thick); if (reach < total - 2) arrow(drawn, line, thick * 1.7);
    }

    // Свет TRACE ищет и находит
    const scale = clamp(h / 900, 0.6, 1.15) * (wide ? 1 : 0.68), front = ramp(v, FIELD[0], FIELD[0] + 0.65);
    const spot: Point = [w * (wide ? 0.82 : 0.74), h * lerp(wide ? 0.86 : 0.56, wide ? 0.88 : 0.47, into) + shift];
    const caught = ramp(v, FOUND[0] + 0.52, FOUND[0] + 0.64), beam = ramp(v, FOUND[0] + 0.02, FOUND[0] + 0.2) * (1 - ramp(real, PIN_END, PIN_END + 0.4)) * (1 - 0.45 * ramp(v, HUMAN[0], HUMAN[0] + 0.3));
    if (beam > 0.01) {
      const miss = 1 - ramp(v, FOUND[0] + 0.3, FOUND[0] + 0.55), aim = spot[0] + miss * Math.sin(v * 13) * w * 0.3, half = 130 * scale;
      for (const from of [w * 0.42, w * 1.02]) {
        const g = c.createLinearGradient(from, shift, aim, spot[1]); g.addColorStop(0, `rgba(250,226,180,${0.42 * beam})`); g.addColorStop(1, `rgba(250,226,180,${0.12 * beam})`);
        trace([[from - 12, shift - 20], [from + 12, shift - 20], [aim + half, spot[1]], [aim - half, spot[1]]]); c.closePath(); c.fillStyle = g; c.fill();
      }
      c.beginPath(); c.ellipse(aim, spot[1], half, 22 * scale, 0, 0, 7); c.fillStyle = `rgba(250,226,180,${0.34 * beam})`; c.fill();
    }

    // Пройденный путь
    routes.forEach((r, i) => { if (i <= hop) stroke(slice(r, 0, length(r) * (i < hop ? 1 : part)), line, body); });
    // Найденная цепочка загорается по порядку и приводит к герою
    const shine = ramp(v, FOUND[0] + 0.05, FOUND[0] + 0.6) * 5, last = nodes[4];
    const trail = bevel([last, [Math.max(lane, last[0] + 1), last[1]], [Math.max(lane, last[0] + 1), spot[1] + 6], [spot[0] + 62 * scale, spot[1] + 6]], Math.min(40, w * 0.05));
    if (shine > 4) { const pts = slice(trail, 0, length(trail) * clamp(shine - 4)); stroke(pts, lit, body); arrow(pts, lit, body * 1.55); }
    routes.forEach((r, i) => {
      const g = clamp(shine - i); if (g <= 0) return;
      const pts = slice(r, 0, (length(r) - R * 2.1) * g);
      c.globalAlpha = 0.22; stroke(pts, lit, body * 2.6); c.globalAlpha = 1;
      stroke(pts, lit, body); arrow(pts, lit, body * 1.55);
    });

    // Счета
    c.textAlign = "center";
    nodes.forEach(([x, y], i) => {
      const size = i === 0 ? ramp(real, 0.55, 0.9) : ramp(done, i - 0.12, i);
      if (size <= 0) return;
      const found = clamp(i ? shine - i + 1 : shine * 6);
      c.beginPath(); c.arc(x, y, R * size, 0, 7); c.fillStyle = into > 0.5 || out < 0.5 ? "#fff" : ground; c.fill();
      c.lineWidth = R * 0.42; c.strokeStyle = found > 0.5 ? lit : line; c.stroke();
      const label = Math.max((1 - out) * ramp(size, 0.6, 1) * (1 - ramp(done - i, 0.3, 0.45)), into * found);
      if (label < 0.02) return;
      const below = into < 0.5 || i < 2 || i === 3, name = i < 4 ? HOPS[i].from : HOPS[3].to;
      c.globalAlpha = label; c.fillStyle = isDark(v) ? LIGHT : INK; c.font = `600 ${wide ? 17 : 13}px "Golos Text Variable", sans-serif`;
      c.fillText(name, x, y + (below ? R + (wide ? 30 : 24) : -R - (wide ? 18 : 13))); c.globalAlpha = 1;
    });

    // Мошенник: идёт по линии, радуется, попадает в свет
    const arrive = ramp(real, 0.72, 0.98);
    if (arrive > 0) {
      const at = put(head), x = lerp(at[0], spot[0], front), y = lerp(at[1] - thick / 2, spot[1], front), size = scale * arrive * lerp(1, wide ? 1.3 : 1.15, front);
      const gone = ramp(v, HUMAN[0], HUMAN[0] + 0.3), end = hopRange(3)[1];
      const joy = ramp(v, end - 0.1, end + 0.12) * (1 - caught), shock = caught * (1 - gone);
      const pace = part > 0 && part < 1 ? Math.min(ramp(part, 0, 0.08), 1 - ramp(part, 0.92, 1)) : 0;
      if (done > 3.3 && out < 1) { const [ax, ay] = put([NODES[4][0] + 130 * (scale / near), NODES[4][1]]); c.globalAlpha = 1 - out; drawAtm(c, ax, ay, scale, ramp(done, 3.9, 4)); c.globalAlpha = 1; }
      drawThief(c, x, y, size, { phase: head[0] / 34 / (scale / near), walk: pace, joy, shock, sad: caught * gone, hat: Math.min(hop, 3), t });
      const cash = Math.max(joy, caught); if (cash > 0.01) drawNotes(c, x, y, size, t, cash * lerp(1, 0.75, gone), caught);
      // Облачко при смене маскировки. Без анимаций (t = 0) оно бы застыло на лице
      const nearNode = Math.round(done), puff = t > 0 && done > 0.5 && done < 3.5 ? 1 - Math.abs(done - nearNode) / 0.07 : 0;
      if (puff > 0) for (let i = 0; i < 9; i++) { const a = i * 0.7, r = 20 + (1 - puff) * 34; c.globalAlpha = Math.min(1, puff * 1.4) * 0.9; c.fillStyle = i % 2 ? "#e9dcd3" : "#d6c3c4"; c.beginPath(); c.arc(x + Math.cos(a) * r * size, y + (-185 + Math.sin(a) * r * 0.8) * size, (15 + (i % 3) * 5) * size, 0, 7); c.fill(); }
      c.globalAlpha = 1;
      if (shock > 0.3) { c.fillStyle = lit; c.textAlign = "center"; c.font = `800 ${70 * size}px "Trace Display", sans-serif`; c.fillText("!", x + 74 * size, y - 212 * size); }
      // Сумма над головой
      if (real > 0.95 && part > 0 && out < 0.2) {
        const text = money(HOPS[hop].amount), show = Math.min(ramp(part, 0.1, 0.18), 1 - ramp(part, 0.86, 0.94));
        c.globalAlpha = show; c.font = `600 ${wide ? 19 : 16}px "Golos Text Variable", sans-serif`; c.textAlign = "center";
        const tw = c.measureText(text).width + 28, top = y - 256 * size - 44;
        c.beginPath(); c.roundRect(x - tw / 2, top, tw, 36, 6); c.fillStyle = LIGHT; c.fill();
        c.fillStyle = INK; c.fillText(text, x, top + 25); c.globalAlpha = 1;
      }
    }

    // Последний отрезок: к кнопке и вокруг неё
    if (real > PIN_END) {
      const gap = 12, l = button.left - gap, r = button.right + gap, top = button.top - gap, b = button.bottom + gap, m = (top + b) / 2, side = Math.max(lane, last[0] + 1);
      const way = bevel([[side, spot[1] - 60], [side, m], [r, m]], Math.min(56, w * 0.07));
      const ring = bevel([[r, m], [r, b], [l, b], [l, top], [r, top], [r, m]], 14);
      const a = length(way), o = length(ring), go = (a + o) * ramp(v, PIN_END + 0.05, PIN_END + 0.97), full = go >= a + o - 1;
      const pts = slice(way, 0, Math.min(go, a));
      stroke(pts, lit, body);
      if (go > a) stroke(full ? [...ring, ring[1]] : slice(ring, 0, go - a), lit, 5);
      if (full) arrow(slice(ring, 0, Math.max(1, orbit % o)), lit, 13);
      else arrow(go > a ? slice(ring, 0, go - a) : pts, lit, go > a ? 13 : body * 1.7);
    }
    c.fillStyle = grain; c.fillRect(0, 0, w, h);
  }
  return { resize, draw };
}
/** Середина между двумя цветами сцены, шестнадцатеричной строкой */
function mixHex(a: ColorKeys, b: ColorKeys, v: number) {
  const [p, q] = [a, b].map((k) => mixColor(k, v).match(/\d+/g)!.map(Number));
  return `#${p.map((n, i) => Math.round((n + q[i]) / 2).toString(16).padStart(2, "0")).join("")}`;
}
