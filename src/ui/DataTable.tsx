import { useMemo, useState } from "react";
import { money } from "../core/format";
import type { Analysis, Level, Tx } from "../core/types";
import { CHANNEL, LEVEL, LEVELS, type Selection } from "./labels";
import { Verified } from "./marks";
import { Risk } from "./Risk";

const PAGE = 50;
type Key = "time" | "amount" | "score";

export function DataTable({ analysis: a, onOpen, onCsv }: { analysis: Analysis; onOpen: (s: Selection) => void; onCsv: (txIds: string[]) => void }) {
  const [query, setQuery] = useState(""), [level, setLevel] = useState<Level | "">(""), [channel, setChannel] = useState("");
  const [sort, setSort] = useState<{ key: Key; down: boolean }>({ key: "time", down: false });
  const [page, setPage] = useState(0);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const value = (t: Tx) => (sort.key === "score" ? a.txScores.get(t.id)!.score : t[sort.key]);
    return a.txs
      .filter((t) => (!channel || t.channel === channel) && (!level || a.txScores.get(t.id)!.level === level) && (!q || `${t.id} ${t.from} ${t.to} ${t.city}`.toLowerCase().includes(q)))
      .sort((x, y) => (value(x) - value(y)) * (sort.down ? -1 : 1));
  }, [a, query, level, channel, sort]);
  const channels = useMemo(() => [...new Set(a.txs.map((t) => t.channel))], [a]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE)), current = Math.min(page, pages - 1);
  const head = (key: Key, label: string, cls = "") => (
    <th className={cls} aria-sort={sort.key === key ? (sort.down ? "descending" : "ascending") : "none"}>
      <button className="sort" onClick={() => { setSort({ key, down: sort.key === key ? !sort.down : key !== "time" }); setPage(0); }}>{label}{sort.key === key ? (sort.down ? " ↓" : " ↑") : ""}</button>
    </th>
  );
  const acc = (id: string) => <><button className="link plain" onClick={() => onOpen({ type: "account", id })}>{id}</button><Verified id={id} /></>;
  return (
    <main className="page">
      <div className="filters">
        <input className="search" type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} placeholder="Операция, счёт или город" aria-label="Поиск по таблице" />
        <select value={level} onChange={(e) => { setLevel(e.target.value as Level | ""); setPage(0); }} aria-label="Уровень риска">
          <option value="">Любой риск</option>{LEVELS.map((l) => <option key={l} value={l}>{LEVEL[l]} риск</option>)}
        </select>
        <select value={channel} onChange={(e) => { setChannel(e.target.value); setPage(0); }} aria-label="Канал">
          <option value="">Любой канал</option>{channels.map((c) => <option key={c} value={c}>{CHANNEL[c] ?? c}</option>)}
        </select>
        <span>Найдено: {rows.length}</span>
        <button className="secondary end" disabled={!rows.length} onClick={() => onCsv(rows.map((t) => t.id))}>Скачать найденное в CSV</button>
      </div>
      <div className="table-scroll tall">
        <table>
          <thead><tr><th>Операция</th>{head("time", "Время")}<th>Отправитель</th><th>Получатель</th>{head("amount", "Сумма", "num")}<th>Канал</th><th>Город</th><th className="num">Возраст счёта, дней</th>{head("score", "Риск")}</tr></thead>
          <tbody>{rows.slice(current * PAGE, (current + 1) * PAGE).map((t) => (
            <tr key={t.id}><td><button className="link" onClick={() => onOpen({ type: "tx", id: t.id })}>{t.id}</button></td><td className="nowrap">{t.timestamp}</td><td>{acc(t.from)}</td><td>{acc(t.to)}</td>
              <td className="num">{money(t.amount)}</td><td>{CHANNEL[t.channel] ?? t.channel}</td><td>{t.city}</td><td className="num">{t.senderAge}</td><td><Risk score={a.txScores.get(t.id)!} /></td></tr>
          ))}</tbody>
        </table>
      </div>
      {!rows.length && <p>Ничего не найдено. Измените запрос или уровень риска.</p>}
      <div className="pager">
        <button className="secondary" disabled={current === 0} onClick={() => setPage(current - 1)}>Назад</button>
        <span>{rows.length ? `${current * PAGE + 1}–${Math.min(rows.length, (current + 1) * PAGE)} из ${rows.length}` : "0 строк"}</span>
        <button className="secondary" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Вперёд</button>
      </div>
    </main>
  );
}
