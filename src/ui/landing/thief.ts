/** Герой истории: вымышленный мошенник. Рисуется на холсте, поза складывается из долей настроения от 0 до 1. */
import { clamp, lerp, type Point } from "./story";

export interface Pose {
  /** Фаза шага и насколько он идёт */
  phase: number; walk: number;
  joy: number; shock: number; sad: number;
  hat: number;
  /** Время в секундах для дыхания и танца */
  t: number;
}
type C = CanvasRenderingContext2D;
const COAT = "#8b5f7a", COAT_DARK = "#684560", SCARF = "#dba768", LEGS = "#4d5776", SHOE = "#20263a", SKIN = "#eac6a8", MASK = "#1c2133", GLOVE = "#f1e4d2", BAG = "#cda97c", BAG_DARK = "#a98459";

/** Колено или локоть: точка между a и b при двух костях длиной l */
function joint(a: Point, b: Point, l: number, side: number): Point {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(Math.hypot(dx, dy) || 1, l * 2 - 0.1), k = Math.sqrt(l * l - (d * d) / 4) * side, n = Math.hypot(dx, dy) || 1;
  return [(a[0] + b[0]) / 2 - (dy / n) * k, (a[1] + b[1]) / 2 + (dx / n) * k];
}
function limb(c: C, a: Point, b: Point, l: number, side: number, width: number, color: string) {
  const m = joint(a, b, l, side);
  c.beginPath(); c.moveTo(...a); c.quadraticCurveTo(m[0], m[1], ...b);
  c.lineWidth = width; c.strokeStyle = color; c.stroke();
}
const blob = (c: C, x: number, y: number, rx: number, ry: number, color: string, turn = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, turn, 0, 7); c.fillStyle = color; c.fill(); };
const shape = (c: C, d: string, color: string) => { c.fillStyle = color; c.fill(new Path2D(d)); };

/** Головные уборы: на каждом новом счёте другой. Начало координат на макушке. */
const HATS: ((c: C) => void)[] = [
  (c) => { shape(c, "M-34 8C-36-30 36-30 34 8Z", "#5f8088"); shape(c, "M-37 2H37V14H-37Z", "#7fa0a5"); blob(c, 0, -25, 8, 8, "#7fa0a5"); },
  (c) => { shape(c, "M-34 8C-36-28 34-30 34 8Z", "#a2606a"); shape(c, "M20 0C44-2 60 4 62 13L20 10Z", "#7f4651"); blob(c, 0, -20, 4, 3, "#7f4651"); },
  (c) => { shape(c, "M-30 6L-24-28C-10-36-4-26 2-28C10-34 22-34 25-26L31 6Z", "#4b5270"); shape(c, "M-31-4H30L31 6H-32Z", SCARF); blob(c, 0, 8, 54, 7, "#3a415c"); },
  (c) => { shape(c, "M-28 2L-21-24H21L28 2Z", "#7d8a64"); shape(c, "M-30 0H30L46 16H-46Z", "#68744f"); },
];

function bag(c: C, x: number, y: number, tilt: number) {
  c.save(); c.translate(x, y); c.rotate(tilt);
  shape(c, "M-9-34C-44-20-46 32-22 36H22C46 32 44-20 9-34Z", BAG);
  shape(c, "M9-34C44-20 46 32 22 36H4C30 24 28-14 2-34Z", BAG_DARK);
  shape(c, "M-15-48L-8-34H9L16-48L4-43Z", BAG); c.fillStyle = SCARF; c.fillRect(-11, -37, 22, 6);
  c.fillStyle = "#5b4430"; c.font = '700 34px "Golos Text Variable", sans-serif'; c.textAlign = "center"; c.fillText("₸", -3, 17);
  c.restore();
}

export function drawThief(c: C, x: number, y: number, scale: number, p: Pose) {
  if (scale < 0.02) return;
  const { t, phase, walk, joy, shock, sad } = p, base = clamp(1 - joy - shock - sad);
  const mix = (b: number, j: number, s: number, d: number) => b * base + j * joy + s * shock + d * sad;
  const beat = t * 5.2, jump = joy * Math.abs(Math.sin(beat)) * 24, breath = Math.sin(t * 2) * 1.2;
  c.save(); c.translate(x, y); c.scale(scale, scale); c.lineCap = "round"; c.lineJoin = "round";
  c.globalAlpha = 0.28; blob(c, -8, 3, 58 - jump * 0.5, 7, "#060a12"); c.globalAlpha = 1;

  const free = clamp(joy + shock + sad);
  const carried = 1 - free;
  if (free > 0.02) bag(c, lerp(-46, -84, free), lerp(-130, -35, free), lerp(-0.35, shock * 0.25 + sad * 0.5, free));

  c.translate(0, -jump);
  const lift = walk * Math.abs(Math.cos(phase)) * 5;
  const hip: Point = [mix(0, Math.sin(beat) * 4, -4, 0), -66 - lift + sad * 6];
  const chest: Point = [hip[0] + mix(9 * walk + 2, 0, -9, 13), hip[1] - 72 + breath + sad * 9];
  const head: Point = [chest[0] + mix(4, 0, -3, 12), chest[1] - 34 + sad * 7];

  // Ноги
  for (const side of [1, -1]) {
    const a = phase + (side > 0 ? 0 : Math.PI);
    const foot: Point = [lerp(side * -13, Math.sin(a) * 30, walk) + joy * side * -6 * Math.sin(beat), -7 - walk * Math.max(0, Math.cos(a)) * 15 - joy * Math.max(0, side * Math.sin(beat)) * 10];
    limb(c, [hip[0] + side * -9, hip[1]], foot, 36, -1, 17, side > 0 ? "#3c4562" : LEGS);
    blob(c, foot[0] + 7, foot[1] + 1, 16, 7.5, SHOE);
  }

  // Дальняя рука держит мешок за спиной, потом освобождается
  const far: Point = [chest[0] - 20, chest[1] + 12], wave = Math.sin(beat * 2) * 8;
  const farHand: Point = [mix(chest[0] - 30, chest[0] - 58 + wave, chest[0] - 46, chest[0] - 16), mix(chest[1] - 6, chest[1] - 66, chest[1] - 38, hip[1] + 14)];
  if (carried > 0.98) bag(c, chest[0] - 50 - lift, chest[1] + 12 + lift, -0.35 + Math.sin(phase * 2) * 0.05 * walk);
  limb(c, far, farHand, 36, free > 0.5 ? 1 : -1, 18, COAT_DARK); blob(c, ...farHand, 9.5, 9.5, GLOVE);

  // Пальто
  const [hx, hy] = hip, [cx, cy] = chest, sway = Math.sin(phase) * 5 * walk + Math.sin(beat) * 5 * joy;
  shape(c, `M${cx - 25} ${cy + 6}C${cx - 18} ${cy - 10} ${cx + 18} ${cy - 10} ${cx + 25} ${cy + 6}L${hx + 34 + sway} ${hy + 25}Q${hx + sway} ${hy + 33} ${hx - 36 + sway} ${hy + 25}Z`, COAT);
  shape(c, `M${cx - 25} ${cy + 6}C${cx - 20} ${cy - 6} ${cx - 10} ${cy - 8} ${cx - 4} ${cy - 6}L${hx - 10 + sway} ${hy + 30}L${hx - 36 + sway} ${hy + 25}Z`, COAT_DARK);
  for (const k of [0.3, 0.55, 0.8]) blob(c, lerp(cx + 8, hx + 8 + sway, k), lerp(cy, hy + 22, k), 3, 3, SCARF);

  // Голова
  c.save(); c.translate(...head); c.rotate(mix(0.03, Math.sin(beat) * 0.12, -0.08, 0.3));
  blob(c, 0, 0, 33, 32, SKIN);
  shape(c, "M-34-16Q0-22 34-14V4Q18 10 3 4Q-14 11-34 3Z", MASK);
  const look = mix(4, 0, -5, 3), eye = mix(7, 7, 11.5, 6);
  for (const ex of [-9, 17]) {
    if (joy > 0.5) { c.beginPath(); c.arc(ex, -1, 6.5, Math.PI * 1.1, Math.PI * 1.9); c.strokeStyle = "#fff"; c.lineWidth = 3.6; c.stroke(); continue; }
    blob(c, ex, -5, eye, eye, "#fff"); blob(c, ex + look, -4 + sad * 3, shock > 0.5 ? 2.6 : 3.8, shock > 0.5 ? 2.6 : 3.8, "#141827");
    // Хитрый прищур или грустные веки
    const lid = base * 0.5 + sad * 0.55;
    if (lid > 0.1) { c.save(); c.beginPath(); c.arc(ex, -5, eye + 0.7, 0, 7); c.clip(); c.translate(ex, -5 - eye); c.rotate(sad * (ex < 0 ? -0.35 : 0.35) + base * 0.12); c.fillStyle = MASK; c.fillRect(-14, -8, 28, 8 + eye * 2 * lid * 0.8); c.restore(); }
  }
  blob(c, 6, 8, 5, 4, "#d9a68a");
  if (shock > 0.5) blob(c, 5, 21, 6, 8 * shock, "#5a2b35");
  else {
    const bend = mix(9, 13, 0, -9), open = joy * 13, my = 16 + sad * 6;
    c.beginPath(); c.moveTo(-10, my); c.quadraticCurveTo(5, my + bend, 21, my - base * 3); c.quadraticCurveTo(6, my + bend + open, -10, my); c.closePath();
    c.fillStyle = "#5a2b35"; c.fill(); c.strokeStyle = "#5a2b35"; c.lineWidth = 3; c.stroke();
  }
  const pop = shock * (22 + Math.sin(t * 9) * 2);
  c.translate(0, -22 - pop); c.rotate(shock * -0.18 + sad * 0.1); HATS[p.hat](c);
  c.restore();

  // Шарф и ближняя рука
  c.beginPath(); c.moveTo(cx - 19, cy - 2); c.quadraticCurveTo(cx, cy + 8, cx + 21, cy - 3); c.strokeStyle = SCARF; c.lineWidth = 13; c.stroke();
  limb(c, [cx - 15, cy], [cx - 40 - walk * 12, cy + 12 + Math.sin(phase * 2 + t * 3) * 6 + sad * 14], 18, -1, 9, SCARF);
  const near: Point = [cx + 17, cy + 14];
  const nearHand: Point = [mix(cx + 26 + Math.sin(phase) * 20 * walk, cx + 58 - wave, cx + 46, hx + 26), mix(hy - 2, cy - 66, cy - 36, hy + 16)];
  limb(c, near, nearHand, 36, free > 0.5 ? -1 : 1, 18, "#9a6c88"); blob(c, ...nearHand, 9.5, 9.5, GLOVE);
  c.restore();
}

/** Банкомат в конце пути */
export function drawAtm(c: C, x: number, y: number, s: number, glow: number) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.globalAlpha = 0.28; blob(c, 0, 3, 62, 7, "#060a12"); c.globalAlpha = 1;
  c.beginPath(); c.roundRect(-46, -190, 92, 190, [12, 12, 4, 4]); c.fillStyle = "#3f6470"; c.fill();
  c.beginPath(); c.roundRect(18, -190, 28, 190, [0, 12, 4, 0]); c.fillStyle = "#335260"; c.fill();
  c.beginPath(); c.roundRect(-34, -172, 68, 24, 4); c.fillStyle = SCARF; c.fill();
  c.fillStyle = "#3a2a1c"; c.font = '700 14px "Golos Text Variable", sans-serif'; c.textAlign = "center"; c.fillText("Банкомат", 0, -155, 62);
  c.beginPath(); c.roundRect(-34, -138, 68, 46, 4); c.fillStyle = "#cfe5df"; c.fill();
  c.fillStyle = "#20343c"; c.font = '700 26px "Golos Text Variable", sans-serif'; c.fillText("₸", 0, -106);
  c.fillStyle = "#20343c"; for (let i = 0; i < 9; i++) c.fillRect(-22 + (i % 3) * 16, -82 + Math.floor(i / 3) * 11, 11, 7);
  c.fillRect(-30, -42, 60, 7);
  c.fillStyle = "#b9d3b0"; c.fillRect(-22, -40, 44, 26 * glow);
  c.restore();
}

/** Купюры, которые летают вокруг, пока он радуется */
export function drawNotes(c: C, x: number, y: number, s: number, t: number, joy: number, fall: number) {
  c.save(); c.translate(x, y); c.scale(s, s);
  for (let i = 0; i < 12; i++) {
    const k = (t * 0.28 + i * 0.381) % 1, side = ((i * 0.618) % 1) * 2 - 1;
    const px = side * 118 + Math.sin(t * 2 + i) * 14, py = lerp(-300 + k * 290, -4 - (i % 3) * 3, fall);
    c.save(); c.translate(px, py); c.rotate(lerp(Math.sin(t * 2.4 + i * 2) * 0.8, side * 0.5, fall));
    c.globalAlpha = joy * lerp(Math.min(1, k * 6, (1 - k) * 6), 1, fall);
    c.fillStyle = i % 2 ? "#a9c4a0" : "#c6d6b4"; c.fillRect(-17, -9, 34, 18); c.fillStyle = "#5f7d62"; c.beginPath(); c.arc(0, 0, 5, 0, 7); c.fill(); c.restore();
  }
  c.restore();
}
