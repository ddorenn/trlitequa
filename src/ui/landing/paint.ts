/** Кисти, общие для титула и экрана загрузки. */
import { random } from "./city";
import type { Point } from "./story";

export const alpha = (rgb: string, a: number) => rgb.replace("rgb", "rgba").replace(")", `,${a})`);

export function brushes(c: CanvasRenderingContext2D) {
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
  /** Мягкое пятно света. Цвет в виде rgb(...) */
  function glow(x: number, y: number, rx: number, ry: number, color: string, a: number) {
    if (a <= 0.004) return;
    c.save(); c.translate(x, y); c.scale(1, ry / rx);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, alpha(color, a)); g.addColorStop(1, alpha(color, 0));
    c.fillStyle = g; c.fillRect(-rx, -rx, rx * 2, rx * 2); c.restore();
  }
  function layer(dx: number, dy: number, paint: () => void) { c.save(); c.translate(dx, dy); paint(); c.restore(); }

  /** Лёгкое зерно: небо выглядит мягче, без ступенек на переходах */
  const tile = document.createElement("canvas"); tile.width = tile.height = 160;
  const g = tile.getContext("2d")!, data = g.createImageData(160, 160), next = random(7);
  for (let i = 0; i < data.data.length; i += 4) { data.data[i] = data.data[i + 1] = data.data[i + 2] = next() * 255; data.data[i + 3] = 13; }
  g.putImageData(data, 0, 0);
  return { trace, stroke, arrow, glow, layer, grain: c.createPattern(tile, "repeat")! };
}
