import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Graph, GraphEdge, GraphNode } from "../core/graph";
import { count } from "../core/format";

const R = 13;
type Point = [number, number];

/** Линия перевода: у обычной схемы плавная кривая, у круга дуга вдоль окружности. */
function edgeCurve(e: GraphEdge, from: GraphNode, to: GraphNode, g: Graph): [Point, Point, Point, Point] {
  if (g.ring) {
    const cx = g.width / 2, cy = g.height / 2, mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2;
    const push: Point = [mx + (mx - cx) * 0.45, my + (my - cy) * 0.45];
    const trim = (a: GraphNode, d: number): Point => {
      const l = Math.hypot(push[0] - a.x, push[1] - a.y) || 1;
      return [a.x + ((push[0] - a.x) / l) * d, a.y + ((push[1] - a.y) / l) * d];
    };
    return [trim(from, R), push, push, trim(to, R + 15)];
  }
  const dir = to.x >= from.x ? 1 : -1;
  const same = Math.abs(to.x - from.x) < 1;
  const a: Point = [from.x + dir * R, from.y], b: Point = [to.x + (same ? 1 : -dir) * (R + 15), to.y];
  const reach = same ? 90 : Math.abs(b[0] - a[0]) * 0.45 * dir;
  const bend = e.bend * 1.33;
  return [a, [a[0] + reach, a[1] + bend], [same ? b[0] + 75 : b[0] - reach, b[1] + bend], b];
}

const at = ([a, b, c, d]: [Point, Point, Point, Point], t: number): Point => {
  const u = 1 - t, f = (i: 0 | 1) => u ** 3 * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t ** 3 * d[i];
  return [f(0), f(1)];
};

interface Props {
  graph: Graph;
  selectedTx?: string;
  onAccount: (id: string) => void;
  onEdge: (edge: GraphEdge) => void;
  /** Дополнительные переключатели справа над графом */
  tools?: ReactNode;
}

export function MoneyMap({ graph, selectedTx, onAccount, onEdge, tools }: Props) {
  const order = useMemo(() => [...graph.edges].sort((a, b) => a.time - b.time), [graph]);
  const [step, setStep] = useState<number | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  useEffect(() => { setStep(null); setHover(null); }, [graph]);

  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const shown = new Set(step === null ? order.map((e) => e.id) : order.slice(0, step + 1).map((e) => e.id));
  const current = step === null ? null : order[step];
  // Когда счетов в столбце много, подпись в одну строку
  const perColumn = new Map<number, number>();
  for (const n of graph.nodes) perColumn.set(n.x, (perColumn.get(n.x) ?? 0) + 1);
  const dense = Math.max(...perColumn.values()) > 5;
  // На большом графе подписи мешают друг другу, показываем только ту, на которую навели
  const crowded = perColumn.size > 3 && graph.edges.length > 9;
  const maxLog = Math.log(Math.max(...graph.edges.map((e) => e.amount), 10));
  const key = (run: () => void) => (ev: React.KeyboardEvent) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); run(); } };

  return (
    <figure className="map">
      <div className="map-bar">
        {order.length > 1 && (step === null
          ? <button className="secondary" onClick={() => setStep(0)}>Проследить по шагам</button>
          : <>
            <button className="secondary" disabled={step === 0} onClick={() => setStep(step - 1)}>Предыдущий шаг</button>
            <button className="secondary" disabled={step === order.length - 1} onClick={() => setStep(step + 1)}>Следующий шаг</button>
            <button className="secondary" onClick={() => setStep(null)}>Показать всё</button>
          </>)}
        <span className="map-now" aria-live="polite">
          {current ? <>Шаг {step! + 1} из {order.length}: {current.from} перевёл {current.title} на {current.to}, {current.note}</>
            : graph.hidden ? <>Показаны самые важные связи, скрыто ещё {count(graph.hidden, "счёт", "счёта", "счетов")}.{crowded && " Наведите на стрелку, чтобы увидеть сумму."}</>
            : <>Нажмите на счёт или стрелку, чтобы узнать подробности</>}
        </span>
        {tools}
      </div>
      <div className="map-scroll">
        <svg viewBox={`0 0 ${graph.width} ${graph.height}`} role="group" aria-label="Граф переводов между счетами">
          <defs>
            {(["low", "medium", "high"] as const).map((l) => (
              <marker key={l} id={`arrow-${l}`} viewBox="0 0 14 16" refX="1" refY="8" markerWidth="14" markerHeight="16" markerUnits="userSpaceOnUse" orient="auto">
                <path d="M0 0 14 8 0 16z" className={`arrow ${l}`} />
              </marker>
            ))}
          </defs>
          {graph.edges.map((e) => {
            const c = edgeCurve(e, nodes.get(e.from)!, nodes.get(e.to)!, graph);
            const d = `M${c[0]} C${c[1]} ${c[2]} ${c[3]}`;
            const width = Math.max(2, 7 * (Math.log(e.amount) / maxLog) ** 4);
            const chosen = selectedTx && e.txIds.includes(selectedTx);
            return (
              <g key={e.id} className={`edge ${e.level} ${shown.has(e.id) ? "" : "hidden-edge"} ${chosen || current?.id === e.id ? "chosen" : ""}`}
                role="button" tabIndex={0} aria-label={`${e.from} на ${e.to}, ${e.title}, ${e.note}`}
                onClick={() => onEdge(e)} onKeyDown={key(() => onEdge(e))}
                onMouseEnter={() => setHover(e.id)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(e.id)} onBlur={() => setHover(null)}>
                <path d={d} className="hit" />
                <path d={d} className="line" style={{ strokeWidth: width }} markerEnd={`url(#arrow-${e.level})`} />
              </g>
            );
          })}
          {graph.edges.filter((e) => !crowded || e.id === hover || e.id === current?.id).map((e) => {
            const [x, y] = at(edgeCurve(e, nodes.get(e.from)!, nodes.get(e.to)!, graph), e.labelAt);
            const w = dense ? (e.title.length + e.note.length) * 7.6 + 14 : Math.max(e.title.length * 8.4, e.note.length * 7) + 12;
            return (
              <g key={e.id} transform={`translate(${x} ${y})`} className={`edge-label ${shown.has(e.id) ? "" : "hidden-edge"}`}>
                <rect x={-w / 2} y={dense ? -11 : -19} width={w} height={dense ? 22 : 38} rx="4" />
                <text y={dense ? 5 : -2}>{e.title}<tspan className="when" {...(dense ? { dx: 6 } : { x: 0, dy: 16 })}>{e.note}</tspan></text>
              </g>
            );
          })}
          {graph.nodes.map((n) => {
            const pos = { below: [0, 32, "middle"], above: [0, n.role ? -38 : -22, "middle"], left: [-22, n.role ? -2 : 5, "end"], right: [22, n.role ? -2 : 5, "start"] }[n.label] as [number, number, "middle" | "end" | "start"];
            return (
              <g key={n.id} transform={`translate(${n.x} ${n.y})`} className={`node ${n.level} ${n.focus ? "focus" : ""}`}
                role="button" tabIndex={0} aria-label={`Счёт ${n.id}, риск ${n.score}${n.role ? `, ${n.role}` : ""}`}
                onClick={() => onAccount(n.id)} onKeyDown={key(() => onAccount(n.id))}>
                <circle r={n.focus ? R + 7 : 22} className="halo" />
                <circle r={R} className="dot" />
                <text x={pos[0]} y={pos[1]} textAnchor={pos[2]}>{n.id}</text>
                {n.role && <text x={pos[0]} y={pos[1] + 16} textAnchor={pos[2]} className="role">{n.label === "left" || n.label === "right" ? (graph.ring ? n.role : `риск ${n.score}`) : n.role}</text>}
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption>
        <span className="key high">высокий риск</span><span className="key medium">средний</span><span className="key low">низкий</span>
        <span>Чем толще линия, тем больше сумма</span><span className="swipe">Граф можно двигать вбок</span>
      </figcaption>
    </figure>
  );
}
