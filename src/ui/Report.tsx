import { useContext } from "react";
import { money } from "../core/format";
import type { Analysis } from "../core/types";
import { CHANNEL, LEVEL } from "./labels";
import { MarksContext } from "./marks";

export interface ReportData { title: string; txIds: string[] }

/** 2026-11-25 13:14:02 → 25.11.2026 13:14 */
const when = (t: string) => `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)} ${t.slice(11, 16)}`;

/** Краткий отчёт: только факты об операциях, без графа и пояснений. */
export function Report({ analysis: a, fileName, data, onBack, onCsv }: { analysis: Analysis; fileName: string; data: ReportData; onBack: () => void; onCsv: () => void }) {
  const { verified } = useContext(MarksContext);
  const rows = data.txIds.map((id) => a.txById.get(id)!).sort((x, y) => x.time - y.time);
  const notes = [...new Set(rows.flatMap((t) => [t.from, t.to]))].filter((id) => verified.has(id));
  const accounts = new Set(rows.flatMap((t) => [t.from, t.to])).size;
  return (
    <main className="page report">
      <div className="actions no-print">
        <button className="link" onClick={onBack}>Назад</button>
        <button className="primary" onClick={() => window.print()}>Сохранить в PDF</button>
        <button className="secondary" onClick={onCsv}>Скачать CSV</button>
      </div>
      <article className="sheet">
        <h1>Краткий отчёт об операциях</h1>
        <dl>
          <div><dt>Основание</dt><dd>{data.title}</dd></div><div><dt>Файл</dt><dd>{fileName}</dd></div>
          <div><dt>Период</dt><dd>{when(rows[0].timestamp)}{rows.length > 1 && ` – ${when(rows.at(-1)!.timestamp)}`}</dd></div>
          <div><dt>Операций</dt><dd>{rows.length}</dd></div><div><dt>Счетов</dt><dd>{accounts}</dd></div>
          <div><dt>Сумма всех переводов</dt><dd>{money(rows.reduce((n, t) => n + t.amount, 0))}</dd></div>
          <div><dt>Сформирован</dt><dd>{new Date().toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" })}</dd></div>
        </dl>
        <div className="table-scroll"><table>
          <thead><tr><th>№</th><th>Операция</th><th>Время</th><th>Отправитель</th><th>Получатель</th><th className="num">Сумма</th><th>Канал</th><th>Город</th><th>Риск</th><th>Причины</th></tr></thead>
          <tbody>{rows.map((t, i) => { const s = a.txScores.get(t.id)!; return (
            <tr key={t.id}><td>{i + 1}</td><td>{t.id}</td><td className="nowrap">{when(t.timestamp)}</td><td>{t.from}</td><td>{t.to}</td><td className="num">{money(t.amount)}</td>
              <td>{CHANNEL[t.channel] ?? t.channel}</td><td>{t.city}</td><td className="nowrap">{s.score}, {LEVEL[s.level]}</td><td className="reasons">{s.reasons.join("; ")}</td></tr>); })}</tbody>
        </table></div>
        {notes.length > 0 && <p>Пометки аналитика о клиентах: {notes.map((id) => `${id}, проверен (${verified.get(id)})`).join("; ")}.</p>}
        <p>Оценка риска не доказывает вину.</p>
      </article>
    </main>
  );
}
