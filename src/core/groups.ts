/** Сообщества: счета, которые связаны между собой подозрительными переводами (компоненты связности). */
import { clock, count, dayMonth, money } from "./format";
import type { Graph, GraphEdge, GraphNode } from "./graph";
import { HIGH } from "./score";
import type { Analysis, Tx } from "./types";

export interface Group { id: string; accounts: string[]; txIds: string[]; total: number; score: number; schemeIds: string[] }

export function findGroups(a: Analysis): Group[] {
  const risky = a.txs.filter((t) => a.txScores.get(t.id)!.score >= HIGH);
  return a.communities.map((members) => {
    const inside = new Set(members), txs = risky.filter((t) => inside.has(t.from)), ids = new Set(txs.map((t) => t.id));
    return {
      id: members.reduce((x, y) => (x < y ? x : y)),
      accounts: [...members].sort((x, y) => a.accounts.get(y)!.score.score - a.accounts.get(x)!.score.score || x.localeCompare(y)),
      txIds: txs.map((t) => t.id), total: txs.reduce((n, t) => n + t.amount, 0),
      score: Math.max(...txs.map((t) => a.txScores.get(t.id)!.score)),
      schemeIds: a.schemes.filter((s) => s.txIds.some((id) => ids.has(id))).map((s) => s.id),
    };
  }).sort((x, y) => y.accounts.length - x.accounts.length || y.total - x.total);
}

/** Раскладка группы: связанные счета притягиваются, остальные расталкиваются. Случайности нет, картинка всегда одна и та же. */
export function groupGraph(a: Analysis, g: Group): Graph {
  const width = 1000, n = g.accounts.length, height = Math.min(760, 300 + n * 14), padX = 70, padY = 45;
  const pairs = new Map<string, Tx[]>();
  for (const id of g.txIds) {
    const t = a.txById.get(id)!, key = `${t.from}|${t.to}`;
    if (t.from !== t.to) pairs.set(key, [...(pairs.get(key) ?? []), t]);
  }
  const at = new Map(g.accounts.map((id, i) => [id, { x: 0.5 + 0.4 * Math.cos((2 * Math.PI * i) / n), y: 0.5 + 0.4 * Math.sin((2 * Math.PI * i) / n) }]));
  const k = 0.9 / Math.sqrt(n);
  for (let round = 0; round < 400; round++) {
    const move = new Map(g.accounts.map((id) => [id, { x: 0, y: 0 }])), heat = 0.08 * (1 - round / 400);
    const push = (p: string, q: string, force: (d: number) => number) => {
      const u = at.get(p)!, v = at.get(q)!, dx = u.x - v.x, dy = u.y - v.y, d = Math.hypot(dx, dy) || 0.001, f = force(d);
      move.get(p)!.x += (dx / d) * f; move.get(p)!.y += (dy / d) * f; move.get(q)!.x -= (dx / d) * f; move.get(q)!.y -= (dy / d) * f;
    };
    g.accounts.forEach((p, i) => g.accounts.slice(i + 1).forEach((q) => push(p, q, (d) => (k * k) / d)));
    for (const key of pairs.keys()) { const [p, q] = key.split("|"); push(p, q, (d) => -(d * d) / k); }
    for (const [id, m] of move) { const l = Math.hypot(m.x, m.y) || 1, p = at.get(id)!; p.x += (m.x / l) * Math.min(l, heat); p.y += (m.y / l) * Math.min(l, heat); }
  }
  const xs = [...at.values()].map((p) => p.x), ys = [...at.values()].map((p) => p.y);
  const fit = (v: number, all: number[], pad: number, size: number) => { const lo = Math.min(...all), span = Math.max(...all) - lo; return span < 0.01 ? size / 2 : pad + ((v - lo) / span) * (size - pad * 2); };
  const spots = g.accounts.map((id) => ({ id, x: fit(at.get(id)!.x, xs, padX, width), y: fit(at.get(id)!.y, ys, padY, height) }));
  // Подпись занимает место под кружком, поэтому соседей раздвигаем
  for (let round = 0; round < 120; round++) spots.forEach((p, i) => spots.slice(i + 1).forEach((q) => {
    const dx = 88 - Math.abs(p.x - q.x), dy = 62 - Math.abs(p.y - q.y);
    if (dx <= 0 || dy <= 0) return;
    if (dx < dy) { const s = p.x < q.x ? -dx / 2 : dx / 2; p.x += s; q.x -= s; } else { const s = p.y < q.y ? -dy / 2 : dy / 2; p.y += s; q.y -= s; }
    for (const s of [p, q]) { s.x = Math.min(width - padX, Math.max(padX, s.x)); s.y = Math.min(height - padY, Math.max(padY, s.y)); }
  }));
  const nodes = spots.map(({ id, x, y }): GraphNode => { const s = a.accounts.get(id)!.score; return { id, x, y, score: s.score, level: s.level, focus: false, label: "below" }; });
  const edges = [...pairs].map(([key, txs]): GraphEdge => {
    const [from, to] = key.split("|"), amount = txs.reduce((s, t) => s + t.amount, 0), last = txs.at(-1)!;
    return { id: key, from, to, amount, level: "high", time: last.time, txIds: txs.map((t) => t.id), title: money(amount), labelAt: 0.5,
      note: txs.length > 1 ? count(txs.length, "перевод", "перевода", "переводов") : `${dayMonth(last.timestamp)} ${clock(last.timestamp)}`, bend: pairs.has(`${to}|${from}`) ? 34 : 0 };
  });
  return { nodes, edges, width, height, hidden: 0, ring: false };
}
