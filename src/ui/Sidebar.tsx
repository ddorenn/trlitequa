import { useEffect, useMemo, useRef, useState } from "react";
import type { Analysis, Level, SchemeKind } from "../core/types";
import { count, money } from "../core/format";
import { levelOf } from "../core/score";
import { KIND, LEVEL, LEVELS, type Mode, type Queue, type Selection } from "./labels";
import { Risk } from "./Risk";

const PAGE = 60;

/** Очередь на проверку: схемы, операции или счета, самые рискованные сверху. */
export function Sidebar({ analysis: a, selection, flagged, queue, onQueue, onSelect }: {
  analysis: Analysis; selection: Selection; flagged: Set<string>; queue: Queue;
  onQueue: (q: Queue) => void; onSelect: (s: Selection) => void;
}) {
  const { mode, level, onlyFlagged } = queue;
  const [query, setQuery] = useState(""), [kind, setKind] = useState<SchemeKind | "">(""), [bySize, setBySize] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const list = useRef<HTMLUListElement>(null);
  /** Место в очереди сохраняется, даже если аналитик ушёл смотреть соседний счёт */
  const last = useRef<Partial<Record<Mode, string>>>({});
  last.current[selection.type] = selection.id;

  const items = useMemo(() => {
    if (mode === "scheme") return a.schemes.map((s) => {
      const accounts = Object.keys(s.roles);
      return {
        id: s.id, kind: s.kind, score: { score: s.score, level: levelOf(s.score) }, title: KIND[s.kind], extra: money(s.total), size: s.total,
        text: accounts.slice(0, 3).join(", ") + (accounts.length > 3 ? ` и ещё ${accounts.length - 3}` : ""),
        search: [KIND[s.kind], ...s.txIds, ...accounts].join(" "),
      };
    });
    if (mode === "tx") return a.txs.map((t) => ({ t, score: a.txScores.get(t.id)! })).sort((x, y) => y.score.score - x.score.score || y.t.amount - x.t.amount)
      .map(({ t, score }) => ({ id: t.id, kind: "", score, title: t.id, extra: money(t.amount), size: t.amount, text: score.reasons[0], search: `${t.id} ${t.from} ${t.to} ${t.city}` }));
    return [...a.accounts.values()].sort((x, y) => y.score.score - x.score.score || x.id.localeCompare(y.id))
      .map((c) => ({ id: c.id, kind: "", score: c.score, title: c.id, extra: money(c.sent + c.received), size: c.sent + c.received, text: c.score.reasons[0], search: c.id }));
  }, [a, mode]);

  const q = query.trim().toLowerCase();
  const found = useMemo(() => {
    const rows = items.filter((i) => (!q || i.search.toLowerCase().includes(q)) && (!level || i.score.level === level)
      && (mode !== "scheme" || !kind || i.kind === kind) && (!onlyFlagged || flagged.has(`${mode}:${i.id}`)));
    return bySize ? [...rows].sort((x, y) => y.size - x.size) : rows;
  }, [items, q, level, kind, mode, onlyFlagged, flagged, bySize]);
  const place = found.findIndex((i) => i.id === last.current[mode]), current = selection.type === mode;
  const filtered = Boolean(q || level || onlyFlagged || (mode === "scheme" && kind));
  const flags = [...flagged].filter((f) => f.startsWith(`${mode}:`)).length;

  useEffect(() => { setLimit(PAGE); list.current?.scrollTo(0, 0); }, [mode, level, kind, onlyFlagged, q, bySize]);

  function go(index: number, focus: boolean) {
    const next = found[index];
    if (!next) return;
    if (index >= limit) setLimit(index + PAGE);
    onSelect({ type: mode, id: next.id });
    requestAnimationFrame(() => {
      const row = list.current?.querySelectorAll<HTMLElement>("[data-row]")[index];
      row?.scrollIntoView({ block: "nearest" }); if (focus) row?.focus({ preventScroll: true });
    });
  }
  const reset = () => { setQuery(""); setKind(""); onQueue({ mode, level: "", onlyFlagged: false }); };
  const tab = (m: Mode, label: string, n: number) => (
    <button aria-pressed={mode === m} onClick={() => onQueue({ ...queue, mode: m })}>{label} <span className="n">{n}</span></button>
  );

  return (
    <aside className="sidebar" aria-label="Очередь на проверку">
      <div className="switch" role="group" aria-label="Что показать в списке">{tab("scheme", "Схемы", a.schemes.length)}{tab("tx", "Операции", a.txs.length)}{tab("account", "Счета", a.accounts.size)}</div>
      <div className="sidebar-filters">
        <input className="search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Номер счёта или операции" aria-label="Поиск" />
        <select value={level} onChange={(e) => onQueue({ ...queue, level: e.target.value as Level | "" })} aria-label="Уровень риска">
          <option value="">Любой риск</option>{LEVELS.map((l) => <option key={l} value={l}>{LEVEL[l]} риск</option>)}
        </select>
        <select value={bySize ? "size" : "risk"} onChange={(e) => setBySize(e.target.value === "size")} aria-label="Порядок">
          <option value="risk">По риску</option><option value="size">{mode === "account" ? "По обороту" : "По сумме"}</option>
        </select>
        {mode === "scheme" && <select className="wide" value={kind} onChange={(e) => setKind(e.target.value as SchemeKind | "")} aria-label="Вид схемы">
          <option value="">Все виды схем</option>
          {(Object.keys(KIND) as SchemeKind[]).map((k) => { const n = a.schemes.filter((s) => s.kind === k).length; return n > 0 && <option key={k} value={k}>{KIND[k]} ({n})</option>; })}
        </select>}
        <label className="check wide"><input type="checkbox" checked={onlyFlagged} onChange={(e) => onQueue({ ...queue, onlyFlagged: e.target.checked })} /> Только отмеченные для проверки ({flags})</label>
      </div>
      <ul className="list" ref={list} onKeyDown={(e) => {
        const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
        if (step) { e.preventDefault(); go(Math.max(0, place + step), true); }
      }}>
        {found.slice(0, limit).map((i) => {
          const marked = flagged.has(`${mode}:${i.id}`);
          return (
            <li key={i.id}>
              <button data-row aria-current={current && selection.id === i.id} onClick={() => onSelect({ type: mode, id: i.id })}>
                <Risk score={i.score} />
                <span className="item"><span className="item-top"><b>{i.title}</b><span>{i.extra}</span></span><span className="item-text">{i.text}</span>{marked && <span className="item-flag">Отмечено для проверки</span>}</span>
              </button>
            </li>
          );
        })}
        {!found.length && <li className="empty">{onlyFlagged && !flags ? "Здесь пока ничего не отмечено." : items.length ? "Ничего не найдено." : "Подозрительных схем не найдено. Посмотрите операции."}
          {filtered && <> <button className="link" onClick={reset}>Сбросить фильтры</button></>}</li>}
        {found.length > limit && <li><button className="link more" onClick={() => setLimit(limit + PAGE)}>Показать ещё, осталось {found.length - limit}</button></li>}
      </ul>
      <div className="sidebar-foot">
        <button className="secondary" disabled={place <= 0} onClick={() => go(place - 1, false)}>Предыдущая</button>
        <span>{place >= 0 ? `${place + 1} из ${found.length}` : count(found.length, "строка", "строки", "строк")}</span>
        <button className="secondary" disabled={!found.length || place === found.length - 1} onClick={() => go(place + 1, false)}>Следующая</button>
      </div>
    </aside>
  );
}
