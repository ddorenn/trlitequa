/** Раскладка графа: где стоит каждый счёт и как идут стрелки. */
import type { Analysis, Level, Scheme, Tx } from "./types";
import { count, clock, dayMonth, money } from "./format";

export interface GraphNode { id: string; x: number; y: number; score: number; level: Level; role?: string; focus: boolean; label: "below" | "left" | "right" | "above" }
export interface GraphEdge { id: string; from: string; to: string; level: Level; amount: number; title: string; note: string; time: number; txIds: string[]; bend: number; labelAt: number }
export interface Graph { nodes: GraphNode[]; edges: GraphEdge[]; width: number; height: number; hidden: number; ring: boolean }

const WIDTH = 1000;

const node = (a: Analysis, id: string, x: number, y: number, extra: Partial<GraphNode> = {}): GraphNode => {
  const s = a.accounts.get(id)!.score;
  return { id, x, y, score: s.score, level: s.level, focus: false, label: "below", ...extra };
};

const txEdge = (a: Analysis, t: Tx): GraphEdge => ({
  id: t.id, from: t.from, to: t.to, level: a.txScores.get(t.id)!.level, amount: t.amount,
  title: money(t.amount), note: clock(t.timestamp), time: t.time, txIds: [t.id], bend: 0, labelAt: 0.5,
});

/** Граф одной схемы: слева направо по ходу денег, круг рисуем кругом. */
export function schemeGraph(a: Analysis, scheme: Scheme): Graph {
  const txs = scheme.txIds.map((id) => a.txById.get(id)!);
  const edges = txs.map((t) => txEdge(a, t));

  // Для карты в двух городах главное город, а не только время
  if (scheme.kind === "travel") edges.forEach((e, i) => { e.note = `${txs[i].city}, ${e.note}`; });

  if (scheme.kind === "cycle") {
    const height = 440, r = 150;
    const nodes = txs.map((t, i) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / txs.length;
      const x = WIDTH / 2 + r * 1.9 * Math.cos(angle), y = height / 2 + r * Math.sin(angle);
      return node(a, t.from, x, y, { role: scheme.roles[t.from], label: Math.abs(Math.cos(angle)) < 0.3 ? (y < height / 2 ? "above" : "below") : x < WIDTH / 2 ? "left" : "right" });
    });
    return { nodes, edges, width: WIDTH, height, hidden: 0, ring: true };
  }

  const column = new Map<string, number>();
  for (const t of txs) {
    if (!column.has(t.from)) column.set(t.from, 0);
    column.set(t.to, Math.max(column.get(t.to) ?? 0, column.get(t.from)! + 1));
  }
  const columns: string[][] = [];
  for (const [id, c] of column) (columns[c] ??= []).push(id);
  const filled = columns.filter(Boolean), rows = Math.max(...filled.map((c) => c.length));

  // Параллельные переводы одному получателю разводим дугами
  const pairs = new Map<string, GraphEdge[]>();
  for (const e of edges) pairs.set(`${e.from}|${e.to}`, [...(pairs.get(`${e.from}|${e.to}`) ?? []), e]);
  const parallel = Math.max(...[...pairs.values()].map((p) => p.length));
  for (const p of pairs.values()) p.forEach((e, i) => { e.bend = (i - (p.length - 1) / 2) * 52; });

  const height = Math.max(300, rows > 6 ? rows * 48 + 60 : rows * 110, parallel * 52 + 60);
  const margin = rows > 1 ? 150 : 90, step = (WIDTH - margin * 2) / Math.max(1, filled.length - 1);
  const zigzag = rows === 1 && filled.length > 3;
  const nodes = filled.flatMap((ids, c) => ids.map((id, r) => {
    const y = height / 2 + (r - (ids.length - 1) / 2) * Math.min(110, (height - 60) / Math.max(1, ids.length)) + (zigzag ? (c % 2 ? 42 : -42) : 0);
    const label = ids.length === 1 ? (zigzag && c % 2 === 0 ? "above" : "below") : c === 0 ? "left" : c === filled.length - 1 ? "right" : "below";
    return node(a, id, margin + c * step, y, { role: scheme.roles[id], label });
  }));
  const incoming = (id: string) => new Set(edges.filter((e) => e.to === id).map((e) => e.from)).size;
  const outgoing = (id: string) => new Set(edges.filter((e) => e.from === id).map((e) => e.to)).size;
  for (const e of edges) e.labelAt = incoming(e.to) > 1 ? 0.28 : outgoing(e.from) > 1 ? 0.72 : 0.5;
  return { nodes, edges, width: WIDTH, height, hidden: 0, ring: false };
}

/** Окружение счёта на 1–2 шага: слева те, кто платил ему, справа те, кому платил он. */
export function accountGraph(a: Analysis, focus: string, depth: 1 | 2): Graph {
  const PER_SIDE = depth === 1 ? 9 : 6, PER_NODE = 2;
  type Link = { from: string; to: string; txs: Tx[]; risk: number; amount: number };
  let hidden = 0;

  const links = (id: string, side: -1 | 1): Link[] => {
    const map = new Map<string, Link>();
    for (const txId of a.accounts.get(id)!.txIds) {
      const t = a.txById.get(txId)!;
      if ((side === 1 ? t.from : t.to) !== id || t.from === t.to) continue;
      const key = side === 1 ? t.to : t.from;
      const l = map.get(key) ?? { from: t.from, to: t.to, txs: [], risk: 0, amount: 0 };
      l.txs.push(t); l.amount += t.amount; l.risk = Math.max(l.risk, a.txScores.get(t.id)!.score);
      map.set(key, l);
    }
    return [...map.values()].sort((x, y) => y.risk - x.risk || y.amount - x.amount);
  };

  const col = new Map<string, number>([[focus, 0]]), kept: Link[] = [];
  const expand = (id: string, side: -1 | 1, limit: number) => {
    let added = 0;
    for (const l of links(id, side)) {
      const other = side === 1 ? l.to : l.from;
      if (col.has(other)) { if (!kept.some((k) => k.from === l.from && k.to === l.to)) kept.push(l); continue; }
      if (added >= limit) { hidden++; continue; }
      col.set(other, col.get(id)! + side); kept.push(l); added++;
    }
  };
  expand(focus, 1, PER_SIDE); expand(focus, -1, PER_SIDE);
  if (depth === 2) {
    for (const [id, c] of [...col]) if (c !== 0) expand(id, c > 0 ? 1 : -1, PER_NODE);
  }

  const columns = new Map<number, string[]>();
  for (const [id, c] of col) columns.set(c, [...(columns.get(c) ?? []), id]);
  const min = Math.min(...columns.keys()), max = Math.max(...columns.keys());
  const rows = Math.max(...[...columns.values()].map((c) => c.length));
  const height = Math.max(300, rows * 44 + 60), margin = 130;
  const step = (WIDTH - margin * 2) / Math.max(1, max - min);
  const nodes = [...columns].flatMap(([c, ids]) => ids.map((id, r) =>
    node(a, id, max === min ? WIDTH / 2 : margin + (c - min) * step, height / 2 + (r - (ids.length - 1) / 2) * Math.min(90, (height - 50) / ids.length),
      { focus: id === focus, label: c === min && c !== 0 ? "left" : c === max && c !== 0 ? "right" : "below" })));
  const edges = kept.map((l): GraphEdge => {
    const last = l.txs.at(-1)!;
    return {
      id: `${l.from}-${l.to}`, from: l.from, to: l.to, amount: l.amount, time: last.time, txIds: l.txs.map((t) => t.id),
      level: a.txScores.get([...l.txs].sort((x, y) => a.txScores.get(y.id)!.score - a.txScores.get(x.id)!.score)[0].id)!.level,
      title: money(l.amount), note: l.txs.length > 1 ? count(l.txs.length, "перевод", "перевода", "переводов") : dayMonth(last.timestamp),
      bend: kept.some((k) => k.from === l.to && k.to === l.from) ? 34 : 0,
      labelAt: l.to === focus ? 0.28 : l.from === focus ? 0.72 : 0.5,
    };
  });
  return { nodes, edges, width: WIDTH, height, hidden, ring: false };
}
