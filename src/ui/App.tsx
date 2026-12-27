import { useEffect, useMemo, useState } from "react";
import demoCsv from "../../data/transactions.csv?raw";
import { analyze } from "../core/analyze";
import { parseTransactions, type ParseResult } from "../core/csv";
import { reportCsv, resultsCsv } from "../core/export";
import { count, money } from "../core/format";
import type { Analysis } from "../core/types";
import { DataTable } from "./DataTable";
import { Detail } from "./Detail";
import { download, loadFlags, saveFlags } from "./browser";
import type { Selection } from "./labels";
import { Landing } from "./landing/Landing";
import { Made } from "./Made";
import { Method } from "./Method";
import { Sidebar } from "./Sidebar";
import { Start } from "./Start";

interface Loaded { name: string; analysis: Analysis; order: string[]; skipped: ParseResult["skipped"] }
type View = "desk" | "data" | "method";
/** Рабочая часть живёт по адресу #start, всё остальное открывает титульную страницу */
const atWork = () => location.hash === "#start";

export function App() {
  const [file, setFile] = useState<Loaded | null>(null);
  const [error, setError] = useState<string>();
  const [view, setView] = useState<View>("desk");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const [work, setWork] = useState(atWork);
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    history.scrollRestoration = "manual"; // после обновления страницы шторка открывает титул, а не середину
    const change = () => { setIntro(false); setWork(atWork()); scrollTo(0, 0); };
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);

  function open(name: string, text: string) {
    const parsed = parseTransactions(text);
    if (parsed.error) { setError(parsed.error); return; }
    const analysis = analyze(parsed.txs);
    setError(undefined);
    setFile({ name, analysis, order: parsed.txs.map((t) => t.id), skipped: parsed.skipped });
    setFlagged(loadFlags(name));
    setSelection(analysis.schemes[0] ? { type: "scheme", id: analysis.schemes[0].id } : { type: "tx", id: analysis.txs[0].id });
    setView("desk");
  }
  async function openFile(f: File) {
    try { open(f.name, await f.text()); } catch { setError("Файл не удалось прочитать. Попробуйте выбрать его ещё раз."); }
  }
  const high = useMemo(() => (file ? [...file.analysis.txScores.values()].filter((s) => s.level === "high").length : 0), [file]);

  if (!work) return <Landing intro={intro} onIntroEnd={() => setIntro(false)} onStart={() => { location.hash = "start"; }} />;
  if (!file || !selection) return <Start onFile={openFile} onDemo={() => open("transactions.csv", demoCsv)} error={error} />;

  const { analysis } = file, key = `${selection.type}:${selection.id}`;
  const select = (s: Selection) => { setSelection(s); setView("desk"); document.querySelector(".detail")?.scrollIntoView({ block: "start" }); };
  const toggleFlag = () => {
    const next = new Set(flagged);
    if (!next.delete(key)) next.add(key);
    setFlagged(next); saveFlags(file.name, next);
  };
  const tab = (v: View, label: string) => <button aria-current={view === v ? "page" : undefined} onClick={() => setView(v)}>{label}</button>;

  return (
    <>
      <header className="top no-print">
        <div className="top-row">
          <a className="brand" href="#">TRACE Lite</a>
          <nav>{tab("desk", "Расследование")}{tab("data", "Данные")}{tab("method", "Как считается риск")}</nav>
          <div className="top-actions">
            <button className="on-dark" onClick={() => download("results.csv", resultsCsv(analysis, file.order))}>Скачать results.csv</button>
            <label className="on-dark">Загрузить CSV<input type="file" accept=".csv,text/csv" onChange={(e) => { const f = e.target.files?.[0]; if (f) openFile(f); e.target.value = ""; }} /></label>
          </div>
        </div>
        <p className="facts">
          <span>{file.name}</span><span><b>{analysis.txs.length}</b> операций</span><span><b>{analysis.accounts.size}</b> счетов</span>
          <span><b>{money(analysis.totalAmount)}</b> всего</span><span><b>{high}</b> стоит проверить</span>
        </p>
      </header>
      {error && <p className="notice error no-print" role="alert">{error} Открыт прежний файл. <button className="link" onClick={() => setError(undefined)}>Закрыть</button></p>}
      {file.skipped.length > 0 && (
        <details className="notice no-print"><summary>Пропустили {count(file.skipped.length, "строку", "строки", "строк")} с ошибками</summary>
          <ul>{file.skipped.slice(0, 20).map((s) => <li key={s.line}>Строка {s.line}: {s.reason}</li>)}</ul></details>
      )}
      {view === "desk" && (
        <main className="desk">
          <Sidebar analysis={analysis} selection={selection} flagged={flagged} onSelect={select} />
          <Detail analysis={analysis} selection={selection} flagged={flagged.has(key)} onSelect={select} onFlag={toggleFlag} onCsv={(ids) => download(`trace-${selection.id}.csv`, reportCsv(analysis, ids))} />
        </main>
      )}
      {view === "data" && <DataTable analysis={analysis} onOpen={(id) => select({ type: "tx", id })} />}
      {view === "method" && <Method />}
      <Made />
    </>
  );
}
