/** Экран загрузки: тот же вечерний город. Мошенник крадётся по линии денег, луч TRACE идёт за мышкой. */
import { money } from "../../core/format";
import { random, ridge, skyline } from "./city";
import { brushes } from "./paint";
import { clamp, HOPS, length, lerp, ramp, slice, type Point } from "./story";
import { drawThief } from "./thief";

const LINE = "#f2a48f", LIGHT = "#f5efe6";
/** Где стоит сумма относительно счёта, на который она пришла: так подписи не задевают линию */
const LABELS: Point[] = [[52, 22], [0, -60], [0, 26], [0, -60]];
/** Секунд на весь путь */
const LAP = 26;

export function createStartScene(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d")!, { trace, stroke, arrow, glow, layer, grain } = brushes(c);
  let w = 0, h = 0, view = 0, world: ReturnType<typeof build>;
  let progress = 0.3, fear = 0, aim: Point | null = null;

  function build() {
    const wide = w > 900, next = random(9), left = wide ? w * 0.54 : -20, span = wide ? w * 0.4 : w * 0.96;
    const levels = (wide ? [0.7, 0.58, 0.46, 0.6, 0.5] : [0.28, 0.24, 0.19, 0.25, 0.21]).map((k) => k * view);
    const nodes = levels.map((y, i): Point => [left + (wide ? 0 : 40) + (span * i) / 4.15, y]);
    // Между счетами: ровно, наискосок под 45°, снова ровно
    const routes = nodes.slice(1).map((b, i): Point[] => {
      const a = nodes[i], rise = Math.abs(b[1] - a[1]), mid = (a[0] + b[0]) / 2;
      return [a, [mid - rise / 2, a[1]], [mid + rise / 2, b[1]], b];
    });
    const base = wide ? view * 0.72 : view * 0.3, close = wide ? view * 0.99 : view * 0.36;
    return {
      wide, nodes, routes,
      stars: Array.from({ length: Math.round((w * view) / 9000) }, () => [next() * w, next() * view * (wide ? 0.42 : 0.16), 0.5 + next() * 1.1, next() * 6] as const),
      back: ridge(-40, w + 40, base - view * 0.12, (x) => view * (wide ? 0.26 : 0.1) * (0.75 + 0.35 * Math.sin((x / w) * 4 + 4)), Math.max(46, w * 0.055), 57, h),
      middle: skyline({ from: -80, to: w + 80, base, height: () => view * (wide ? 0.2 : 0.09), width: wide ? 74 : 40, seed: 63, depth: h, pane: wide ? 4 : 3, lit: 0.13, dark: wide ? w * 0.46 : undefined }),
      close: skyline({ from: -80, to: w + 80, base: close, height: () => view * (wide ? 0.13 : 0.03), width: wide ? 130 : 60, seed: 77, depth: h, pane: wide ? 6 : 3, lit: 0.12, dark: wide ? w * 0.46 : w }),
    };
  }
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight; view = Math.min(h, innerHeight);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); world = build();
  }

  /** mouse в координатах холста; dt в секундах, при отключённых анимациях 0; hot значит, что над полем держат файл */
  function draw(t: number, dt: number, mouse: Point | null, hot: boolean) {
    const { wide, nodes, routes, stars } = world, mx = mouse ? mouse[0] / w - 0.5 : 0, my = mouse ? mouse[1] / view - 0.5 : 0;
    c.lineJoin = "round"; c.lineCap = "round";
    const sky = c.createLinearGradient(0, 0, 0, wide ? view : view * 0.42);
    sky.addColorStop(0, "#1a2c48"); sky.addColorStop(0.35, "#4d4c72"); sky.addColorStop(0.6, "#c98d8c"); sky.addColorStop(1, "#8a6680");
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    for (const [x, y, r, p] of stars) { c.globalAlpha = 0.4 + 0.35 * Math.sin(t * 1.3 + p); c.fillStyle = LIGHT; c.beginPath(); c.arc(x - mx * 6, y, r, 0, 7); c.fill(); }
    c.globalAlpha = 1;
    glow(w * 0.78 - mx * 10, view * (wide ? 0.5 : 0.18), w * 0.5, view * (wide ? 0.36 : 0.14), "rgb(244,190,150)", 0.5);
    layer(-mx * 14, -my * 6, () => { c.fillStyle = "#6f6283"; c.fill(world.back.path); c.fillStyle = "rgba(240,205,190,.38)"; c.fill(world.back.snow); });
    for (let i = 0; i < 3; i++) glow(((i * 0.41 + t * 0.006 * (i % 2 ? 1 : -1) + 5) % 1.4 - 0.2) * w, view * (wide ? 0.55 : 0.2), w * 0.42, view * 0.09, "rgb(214,160,160)", 0.32);
    const dusk = c.createLinearGradient(0, view * (wide ? 0.5 : 0.2), 0, view * (wide ? 0.95 : 0.4));
    dusk.addColorStop(0, "#2b2f4e"); dusk.addColorStop(0.5, "#443f63"); dusk.addColorStop(1, "#7a5c7a");
    layer(-mx * 30, -my * 10, () => {
      c.fillStyle = dusk; c.fill(world.middle.body); c.fillStyle = "rgba(247,206,150,.6)"; c.fill(world.middle.windows);
      world.middle.lamps.forEach(([x, y], i) => glow(x, y, 9, 9, "rgb(240,140,125)", 0.45 + 0.45 * Math.sin(t * 2.2 + i * 1.7)));
    });

    // Путь денег: снизу на крыши и дальше за край экрана
    const first = nodes[0], last = nodes.at(-1)!, thick = clamp(w / 130, 6, 12), R = wide ? 13 : 8;
    const enter: Point[] = wide ? [[first[0] - 70, h + 20], [first[0] - 70, first[1] + 60], [first[0] - 10, first[1]], first] : [[-20, first[1]], first];
    stroke(enter, LINE, thick); routes.forEach((r) => stroke(r, LINE, thick)); stroke([last, [w + 20, last[1]]], LINE, thick);

    // Луч: за мышкой, а без неё сам обходит крыши
    const lens = routes.map(length), total = lens.reduce((a, b) => a + b, 0);
    let walked = clamp((progress - 0.04) / 0.92) * total, hop = 0;
    while (hop < 3 && walked > lens[hop]) walked -= lens[hop++];
    const [px, py] = slice(routes[hop], 0, Math.max(0.01, walked)).at(-1)!, size = (view / 900) * (wide ? 0.72 : 0.42);
    const free: Point = [lerp(first[0], last[0], 0.5 + 0.5 * Math.sin(t * 0.45)), view * (wide ? 0.56 : 0.24)];
    const want: Point = mouse && (!wide || mouse[0] > w * 0.47) && mouse[1] < view * (wide ? 1 : 0.38) ? mouse : free;
    aim = aim && dt ? [lerp(aim[0], want[0], 1 - Math.exp(-dt * 7)), lerp(aim[1], want[1], 1 - Math.exp(-dt * 7))] : want;
    const radius = (wide ? 0.115 : 0.055) * view * (hot ? 1.5 : 1), from: Point = [w * (wide ? 0.8 : 0.6), -30];
    const beam = c.createLinearGradient(...from, ...aim); beam.addColorStop(0, "rgba(250,226,180,.42)"); beam.addColorStop(1, "rgba(250,226,180,.14)");
    const turn = Math.atan2(aim[1] - from[1], aim[0] - from[0]) + Math.PI / 2, ox = Math.cos(turn) * radius, oy = Math.sin(turn) * radius;
    trace([[from[0] - 8, from[1]], [from[0] + 8, from[1]], [aim[0] + ox, aim[1] + oy], [aim[0] - ox, aim[1] - oy]]); c.closePath(); c.fillStyle = beam; c.fill();
    c.beginPath(); c.arc(aim[0], aim[1], radius, 0, 7); c.fillStyle = "rgba(250,226,180,.24)"; c.fill();

    nodes.forEach(([x, y]) => { c.beginPath(); c.arc(x, y, R, 0, 7); c.fillStyle = "#fff"; c.fill(); c.lineWidth = R * 0.42; c.strokeStyle = LINE; c.stroke(); });
    if (wide) routes.forEach((r, i) => {
      arrow(slice(r, 0, lens[i] - R * 2.1), LINE, thick * 1.5);
      const text = money(HOPS[i].amount), [dx, dy] = LABELS[i], x = r[3][0] + dx, y = r[3][1] + dy;
      c.font = '600 17px "Golos Text Variable", sans-serif'; c.textAlign = "center";
      const tw = c.measureText(text).width + 22;
      c.beginPath(); c.roundRect(x - tw / 2, y, tw, 32, 6); c.fillStyle = "rgba(19,28,46,.82)"; c.fill(); c.fillStyle = LIGHT; c.fillText(text, x, y + 22);
    });

    // Попал в луч: замирает от испуга, ушёл луч: крадётся дальше
    const seen = dt > 0 && Math.hypot(aim[0] - px, aim[1] - (py - 110 * size)) < radius + 45 * size;
    fear = clamp(fear + (seen ? dt * 7 : -dt * 1.6));
    const shock = ramp(fear, 0, 1); progress = (progress + (dt / LAP) * (1 - shock)) % 1;
    const appear = Math.min(ramp(progress, 0, 0.04), 1 - ramp(progress, 0.96, 1));
    drawThief(c, px, py - thick / 2, size * appear, { phase: (px / 30) / Math.max(size, 0.2), walk: dt ? 1 - shock : 0, joy: 0, shock, sad: 0, hat: hop, t });
    if (shock > 0.4) { c.fillStyle = LINE; c.textAlign = "center"; c.font = `800 ${Math.max(30, 74 * size)}px "Trace Display", sans-serif`; c.fillText("!", px + 74 * size, py - 212 * size); }

    layer(-mx * 48, -my * 14, () => { c.fillStyle = "#131c2e"; c.fill(world.close.body); c.fillStyle = "rgba(247,206,150,.42)"; c.fill(world.close.windows); });
    glow(w - Math.max(20, w * 0.05) - 85, h - 36, 190, 44, "rgb(19,28,46)", 1);
    // Под текстом темнее и спокойнее
    const shade = wide ? c.createLinearGradient(0, 0, w * 0.6, 0) : c.createLinearGradient(0, view * 0.3, 0, view * 0.4);
    shade.addColorStop(0, wide ? "rgba(19,28,46,.72)" : "rgba(19,28,46,0)"); shade.addColorStop(wide ? 0.55 : 1, wide ? "rgba(19,28,46,.5)" : "#131c2e"); if (wide) shade.addColorStop(1, "rgba(19,28,46,0)");
    c.fillStyle = shade; c.fillRect(0, 0, wide ? w * 0.6 : w, h);
    c.fillStyle = grain; c.fillRect(0, 0, w, h);
  }
  return { resize, draw };
}
