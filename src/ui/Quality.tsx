import { count } from "../core/format";
import { measure, THRESHOLDS, type Label } from "../core/metrics";
import type { Analysis } from "../core/types";
import type { Selection } from "./labels";

const pct = (v: number | null) => (v === null ? "нет данных" : `${Math.round(v * 100)}%`);
const ops = (n: number) => count(n, "операция", "операции", "операций");

/** Метрики качества по разметке из файла: сколько поймали, где ошиблись и что пропустили. */
export function Quality({ analysis: a, labels, example, onExample, onDemo, onOpen }: {
  analysis: Analysis; labels: Map<string, Label> | null; example: boolean; onExample: () => void; onDemo: () => void; onOpen: (s: Selection) => void;
}) {
  if (!labels) return (
    <main className="page narrow">
      <h1>Качество правил</h1>
      <p className="lead">В этом файле нет разметки: неизвестно, какие операции на самом деле мошеннические. Поэтому точность и полноту по нему посчитать нельзя.</p>
      <div className="actions"><button className="primary" onClick={onExample}>Открыть размеченный пример</button></div>
      <section className="panel"><h2>Как проверить на своих данных</h2>
        <p>Добавьте в CSV колонку is_fraud: 1 для мошеннических операций, 0 для обычных. Правила её не видят, она нужна только для сравнения. Колонка scenario с пояснением необязательна.</p></section>
    </main>
  );
  const [main, soft] = THRESHOLDS.map((t) => measure(a, labels, t)), fraud = main.tp.length + main.fn.length, flagged = main.tp.length + main.fp.length;
  /** Ошибки одного вида показываем вместе */
  const stories = (ids: string[]) => {
    const by = new Map<string, string[]>();
    for (const id of ids) { const s = labels.get(id)!.story ?? "без пояснения"; by.set(s, [...(by.get(s) ?? []), id]); }
    return <ul className="stories">{[...by].sort((x, y) => y[1].length - x[1].length).map(([story, list]) => (
      <li key={story}><b>{story[0].toUpperCase() + story.slice(1)}</b>, {ops(list.length)}
        <span className="ids">{list.slice(0, 12).map((id) => <button key={id} className="link" onClick={() => onOpen({ type: "tx", id })}>{id} ({a.txScores.get(id)!.score})</button>)}{list.length > 12 && <span>и ещё {list.length - 12}</span>}</span></li>
    ))}</ul>;
  };
  return (
    <main className="page narrow">
      <h1>Качество правил</h1>
      <p className="lead">{example ? "Пример с разметкой полностью вымышленный. Сценарии придумали мы сами, в том числе такие, где правила должны ошибиться. На настоящих данных цифры будут другими." : "Сравнили оценки TRACE с разметкой из вашего файла."} Размечено {ops(labels.size)}, из них мошеннических {fraud}.</p>
      {example && <div className="actions no-print"><button className="secondary" onClick={onDemo}>Вернуться к демо-файлу</button></div>}
      <div className="scores">
        <section className="panel"><h2>Точность (precision)</h2><b>{pct(main.precision)}</b><p>{flagged ? `Высокий риск получили ${ops(flagged)}, из них действительно мошеннических ${main.tp.length}.` : "Высокий риск не получила ни одна операция."}</p></section>
        <section className="panel"><h2>Полнота (recall)</h2><b>{pct(main.recall)}</b><p>{fraud ? `Всего мошеннических операций ${fraud}, высокий риск получили ${main.tp.length}.` : "Мошеннических операций в разметке нет."}</p></section>
      </div>
      <section className="panel"><h2>Если изменить порог</h2><div className="table-scroll"><table>
        <thead><tr><th>Считаем подозрительными</th><th className="num">Поймали</th><th className="num">Ложные тревоги</th><th className="num">Пропустили</th><th className="num">Верно не тронули</th><th className="num">Точность</th><th className="num">Полнота</th></tr></thead>
        <tbody>{[main, soft].map((q) => <tr key={q.threshold}><td>Оценка от {q.threshold}{q === main && ", как сейчас"}</td><td className="num">{q.tp.length}</td><td className="num">{q.fp.length}</td><td className="num">{q.fn.length}</td><td className="num">{q.tn}</td><td className="num">{pct(q.precision)}</td><td className="num">{pct(q.recall)}</td></tr>)}</tbody>
      </table></div></section>
      <p className="small">Ниже в скобках стоит оценка риска. Нажмите на операцию, чтобы увидеть причины.</p>
      <div className="two">
        <section className="panel"><h2>Ложные тревоги: {main.fp.length}</h2>{main.fp.length ? stories(main.fp) : <p>Их нет.</p>}</section>
        <section className="panel"><h2>Пропустили: {main.fn.length}</h2>{main.fn.length ? stories(main.fn) : <p>Ничего не пропустили.</p>}</section>
      </div>
    </main>
  );
}
