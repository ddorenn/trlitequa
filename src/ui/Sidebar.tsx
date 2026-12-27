import { useMemo, useState } from "react";
import type { Analysis } from "../core/types";
import { count, money } from "../core/format";
import { KIND, type Selection } from "./labels";
import { levelOf } from "../core/score";
import { Risk } from "./Risk";

type Mode = "scheme" | "tx" | "account";
const PAGE = 60;

export function Sidebar({ analysis: a, selection, flagged, onSelect }: {
  analysis: Analysis; selection: Selection; flagged: Set<string>; onSelect: (s: Selection) => void;
}) {
  const [mode, setMode] = useState<Mode>("scheme");
  const [query, setQuery] = useState("");
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  const items = useMemo(() => {
    if (mode === "scheme") return a.schemes.map((s) => ({
      id: s.id, score: { score: s.score, level: levelOf(s.score) }, title: KIND[s.kind], extra: money(s.total),
      text: Object.keys(s.roles).slice(0, 3).join(", ") + (Object.keys(s.roles).length > 3 ? ` и ещё ${Object.keys(s.roles).length - 3}` : ""),
      search: [KIND[s.kind], ...s.txIds, ...Object.keys(s.roles)].join(" "),
    }));
    if (mode === "tx") return a.txs.map((t) => ({ t, score: a.txScores.get(t.id)! })).sort((x, y) => y.score.score - x.score.score || y.t.amount - x.t.amount)
      .map(({ t, score }) => ({ id: t.id, score, title: t.id, extra: money(t.amount), text: score.reasons[0], search: `${t.id} ${t.from} ${t.to} ${t.city}` }));
    return [...a.accounts.values()].sort((x, y) => y.score.score - x.score.score || x.id.localeCompare(y.id))
      .map((c) => ({ id: c.id, score: c.score, title: c.id, extra: count(c.txIds.length, "операция", "операции", "операций"), text: c.score.reasons[0], search: c.id }));
  }, [a, mode]);

  const q = query.trim().toLowerCase();
  const found = items.filter((i) => (!q || i.search.toLowerCase().includes(q)) && (!onlyFlagged || flagged.has(`${mode}:${i.id}`)));
  const tab = (m: Mode, label: string) => (
    <button aria-pressed={mode === m} onClick={() => { setMode(m); setLimit(PAGE); }}>{label}</button>
  );

  return (
    <aside className="sidebar">
      <div className="switch" role="group" aria-label="Что показать в списке">{tab("scheme", "Схемы")}{tab("tx", "Операции")}{tab("account", "Счета")}</div>
      <input className="search" type="search" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} placeholder="Номер счёта или операции" aria-label="Поиск" />
      <label className="check"><input type="checkbox" checked={onlyFlagged} onChange={(e) => setOnlyFlagged(e.target.checked)} /> Только отмеченные для проверки</label>
      <ul className="list">
        {found.slice(0, limit).map((i) => (
          <li key={i.id}>
            <button aria-current={selection.type === mode && selection.id === i.id} onClick={() => onSelect({ type: mode, id: i.id })}>
              <Risk score={i.score} />
              <span className="item"><b>{i.title}</b><span className="item-extra">{i.extra}{flagged.has(`${mode}:${i.id}`) && ", отмечено"}</span><span className="item-text">{i.text}</span></span>
            </button>
          </li>
        ))}
        {!found.length && <li className="empty">{onlyFlagged ? "Здесь пока ничего не отмечено." : items.length ? "Ничего не найдено. Измените запрос." : "Подозрительных схем не найдено. Посмотрите операции."}</li>}
        {found.length > limit && <li><button className="link" onClick={() => setLimit(limit + PAGE)}>Показать ещё, осталось {found.length - limit}</button></li>}
      </ul>
    </aside>
  );
}
