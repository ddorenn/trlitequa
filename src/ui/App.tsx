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
import { CSV_TYPES, KIND, type Queue, type Selection } from "./labels";
import { Landing } from "./landing/Landing";
import { Made } from "./Made";
import { Method } from "./Method";
import { Sidebar } from "./Sidebar";
import { Start } from "./Start";

interface Loaded { name: string; analysis: Analysis; order: string[]; skipped: ParseResult["skipped"] }
type View = "desk" | "data" | "method";
/** Шаг в истории браузера. back это подпись места, откуда пришли */
interface Step { file: string; view: View; selection: Selection; back?: string }
const FIRST_QUEUE: Queue = { mode: "scheme", level: "", onlyFlagged: false };
/** Рабочая часть живёт по адресу #start, всё остальное открывает титульную страницу */
const atWork = () => location.hash.startsWith("#start");

export function App() {
  const [file, setFile] = useState<Loaded | null>(null);
  const [error, setError] = useState<string>();
  const [view, setView] = useState<View>("desk");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const [queue, setQueue] = useState<Queue>(FIRST_QUEUE);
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
    const first: Selection = analysis.schemes[0] ? { type: "scheme", id: analysis.schemes[0].id } : { type: "tx", id: analysis.txs[0].id };
    setSelection(first); setView("desk"); setQueue({ ...FIRST_QUEUE, mode: first.type });
    history.replaceState({ file: name, view: "desk", selection: first } satisfies Step, "");
  }
  async function openFile(f: File) {
    try { open(f.name, await f.text()); } catch { setError("Файл не удалось прочитать. Попробуйте выбрать его ещё раз."); }
  }
  useEffect(() => {
    const back = (e: PopStateEvent) => {
      const s = e.state as Step | null;
      if (!s || s.file !== file?.name) return;
      const { type, id } = s.selection, a = file.analysis;
      if (!(type === "scheme" ? a.schemes.some((x) => x.id === id) : type === "tx" ? a.txById.has(id) : a.accounts.has(id))) return;
      setSelection(s.selection); setView(s.view);
    };
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, [file]);
  const high = useMemo(() => (file ? [...file.analysis.txScores.values()].filter((s) => s.level === "high").length : 0), [file]);

  if (!work) return <Landing intro={intro} onIntroEnd={() => setIntro(false)} onStart={() => { location.hash = "start"; }} />;
  if (!file || !selection) return <Start onFile={openFile} onDemo={() => open("transactions.csv", demoCsv)} error={error} />;

  const { analysis } = file, key = `${selection.type}:${selection.id}`;
  const title = (s: Selection) => (s.type === "scheme" ? KIND[analysis.schemes.find((x) => x.id === s.id)!.kind].toLowerCase() : s.type === "tx" ? `операция ${s.id}` : `счёт ${s.id}`);
  /** На телефоне и после прокрутки показываем начало карточки */
  const reveal = () => requestAnimationFrame(() => {
    const detail = document.querySelector(".detail"), top = detail?.getBoundingClientRect().top ?? 0;
    if (top < 0 || top > innerHeight * 0.6) detail?.scrollIntoView({ block: "start" });
  });
  /** Переход из очереди: заменяет текущую карточку */
  const pick = (s: Selection) => { history.replaceState({ file: file.name, view: "desk", selection: s } satisfies Step, ""); setSelection(s); setView("desk"); reveal(); };
  /** Переход по ссылке внутри: можно вернуться кнопкой «Назад» здесь или в браузере */
  const follow = (s: Selection) => {
    if (view === "desk" && s.type === selection.type && s.id === selection.id) return;
    history.pushState({ file: file.name, view: "desk", selection: s, back: view === "data" ? "таблица операций" : title(selection) } satisfies Step, "");
    setSelection(s); setView("desk"); reveal();
  };
  const show = (v: View) => { history.replaceState({ file: file.name, view: v, selection } satisfies Step, ""); setView(v); };
  const focusQueue = (q: Queue) => { setQueue(q); show("desk"); };
  const step = history.state as Step | null, back = step?.file === file.name && view === "desk" ? step.back : undefined;
  const toggleFlag = () => {
    const next = new Set(flagged);
    if (!next.delete(key)) next.add(key);
    setFlagged(next); saveFlags(file.name, next);
  };
  const csv = (name: string, ids: string[]) => download(name, reportCsv(analysis, ids));
  /** Все операции, которые относятся к отмеченному */
  const flaggedTx = () => {
    const ids = new Set<string>();
    for (const f of flagged) {
      const cut = f.indexOf(":"), type = f.slice(0, cut), id = f.slice(cut + 1);
      (type === "scheme" ? analysis.schemes.find((x) => x.id === id)?.txIds : type === "account" ? analysis.accounts.get(id)?.txIds : analysis.txById.has(id) ? [id] : [])?.forEach((t) => ids.add(t));
    }
    return file.order.filter((id) => ids.has(id));
  };
  const flaggedMode = (["scheme", "tx", "account"] as const).find((m) => [...flagged].some((f) => f.startsWith(`${m}:`))) ?? queue.mode;
  const tab = (v: View, label: string) => <button aria-current={view === v ? "page" : undefined} onClick={() => show(v)}>{label}</button>;

  return (
    <div className="work">
      <header className="top no-print">
        <a className="brand" href="#">TRACE Lite</a>
        <nav aria-label="Разделы">{tab("desk", "Расследование")}{tab("data", "Данные")}{tab("method", "Как считается риск")}</nav>
        <div className="top-actions">
          <button className="on-dark" onClick={() => download("results.csv", resultsCsv(analysis, file.order))}>Скачать results.csv</button>
          <label className="on-dark">Загрузить CSV<input type="file" accept={CSV_TYPES} onChange={(e) => { const f = e.target.files?.[0]; if (f) openFile(f); e.target.value = ""; }} /></label>
        </div>
      </header>
      <div className="strip no-print">
        <span><b>{file.name}</b></span><span>Операций <b>{analysis.txs.length}</b></span><span>Счетов <b>{analysis.accounts.size}</b></span><span>Оборот <b>{money(analysis.totalAmount)}</b></span>
        <button className="link" onClick={() => focusQueue({ mode: "tx", level: "high", onlyFlagged: false })}>Высокий риск: {count(high, "операция", "операции", "операций")}</button>
        <button className="link" disabled={!flagged.size} onClick={() => focusQueue({ mode: flaggedMode, level: "", onlyFlagged: true })}>Отмечено для проверки: {flagged.size}</button>
        {flagged.size > 0 && <button className="link" onClick={() => csv("trace-checked.csv", flaggedTx())}>Скачать отмеченное в CSV</button>}
      </div>
      {error && <p className="notice error no-print" role="alert">{error} Открыт прежний файл. <button className="link" onClick={() => setError(undefined)}>Закрыть</button></p>}
      {file.skipped.length > 0 && (
        <details className="notice no-print"><summary>Пропустили {count(file.skipped.length, "строку", "строки", "строк")} с ошибками</summary>
          <ul>{file.skipped.slice(0, 20).map((s) => <li key={s.line}>Строка {s.line}: {s.reason}</li>)}</ul></details>
      )}
      {view === "desk" && (
        <main className="desk">
          <Sidebar key={file.name} analysis={analysis} selection={selection} flagged={flagged} queue={queue} onQueue={setQueue} onSelect={pick} />
          <Detail analysis={analysis} fileName={file.name} selection={selection} flagged={flagged.has(key)} back={back} onBack={() => history.back()} onSelect={follow} onFlag={toggleFlag} onCsv={(ids) => csv(`trace-${selection.id}.csv`, ids)} />
        </main>
      )}
      {/* Таблица не закрывается, чтобы после возврата остались фильтры и страница */}
      <div hidden={view !== "data"}><DataTable analysis={analysis} onOpen={follow} onCsv={(ids) => csv("trace-operations.csv", ids)} /></div>
      {view === "method" && <Method />}
      <Made />
    </div>
  );
}
