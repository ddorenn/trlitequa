import { useEffect, useRef, useState } from "react";
import { count } from "../core/format";
import { levelOf } from "../core/score";
import type { Analysis } from "../core/types";
import { KIND, KIND_TEXT, type Selection } from "./labels";
import { DECISION, Verified, type Decision, type Marks } from "./marks";
import { Risk } from "./Risk";
import { TxTable } from "./TxTable";

/** Разбор по очереди: каждая схема показана одной группой операций, аналитик решает и переходит к следующей. */
export function Review({ analysis: a, marks, onDecide, onOpen, onReport, onClose }: {
  analysis: Analysis; marks: Marks; onDecide: (key: string, d: Decision) => void;
  onOpen: (s: Selection) => void; onReport: () => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null), body = useRef<HTMLDivElement>(null);
  // Очередь не меняется, пока окно открыто. Если всё уже разобрано, показываем схемы заново
  const [list] = useState(() => { const open = a.schemes.filter((s) => !marks.decisions.has(`scheme:${s.id}`)); return open.length ? open : a.schemes; });
  const [at, setAt] = useState(0);
  useEffect(() => { dialog.current!.showModal(); }, []);
  useEffect(() => { body.current?.scrollTo(0, 0); }, [at]);

  const s = list[at], key = s && `scheme:${s.id}`, now = key ? marks.decisions.get(key) : undefined;
  const made = (d: Decision) => a.schemes.filter((x) => marks.decisions.get(`scheme:${x.id}`) === d).length;
  const choose = (d: Decision) => { if (now !== d) onDecide(key, d); setAt(at + 1); };
  const verified = s ? Object.keys(s.roles).filter((id) => marks.verified.has(id)) : [];

  return (
    <dialog className="review no-print" ref={dialog} onClose={onClose} aria-labelledby="review-title">
      <header>
        <span aria-live="polite">{s ? `Группа ${at + 1} из ${list.length}` : "Разбор закончен"}</span>
        <button className="link" onClick={() => dialog.current!.close()}>Закрыть</button>
      </header>
      {s ? <>
        <div className="review-body" ref={body}>
          <div className="review-head">
            <div><h2 id="review-title">{KIND[s.kind]}</h2><p>{s.summary}</p></div>
            <Risk score={{ score: s.score, level: levelOf(s.score) }} big />
          </div>
          <p className="review-why">{KIND_TEXT[s.kind]}</p>
          {verified.length > 0 && <p className="review-why">Проверенные клиенты в группе: {verified.map((id) => <span key={id}>{id} <Verified id={id} full /> </span>)}</p>}
          <div className="flush"><h3>{count(s.txIds.length, "операция", "операции", "операций")} в группе</h3><TxTable analysis={a} txIds={s.txIds} onSelect={onOpen} /></div>
        </div>
        <footer>
          {now && <p className="review-now">Сейчас: {DECISION[now].toLowerCase()}</p>}
          <button className="primary" onClick={() => choose("flagged")}>Отметить для проверки</button>
          <button className="secondary" onClick={() => choose("cleared")}>Не подозрительно</button>
          <button className="secondary" onClick={() => setAt(at + 1)}>Пропустить</button>
          <button className="link" onClick={() => onOpen({ type: "scheme", id: s.id })}>Открыть схему</button>
          <button className="link" disabled={!at} onClick={() => setAt(at - 1)}>Предыдущая</button>
        </footer>
      </> : <>
        <div className="review-body">
          <h2 id="review-title">Все группы просмотрены</h2>
          <dl className="facts-list">
            <div><dt>Отмечено для проверки</dt><dd>{made("flagged")}</dd></div><div><dt>Не подозрительно</dt><dd>{made("cleared")}</dd></div>
            <div><dt>Без решения</dt><dd>{a.schemes.length - made("flagged") - made("cleared")}</dd></div>
          </dl>
        </div>
        <footer>
          <button className="primary" disabled={!made("flagged")} onClick={onReport}>Краткий отчёт по отмеченному</button>
          <button className="secondary" onClick={() => setAt(at - 1)}>Предыдущая группа</button>
        </footer>
      </>}
    </dialog>
  );
}
