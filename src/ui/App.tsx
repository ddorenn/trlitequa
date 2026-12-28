import { useEffect, useMemo, useState } from "react";
import demoCsv from "../../data/transactions.csv?raw";
import { analyze } from "../core/analyze";
import { parseTransactions, type ParseResult } from "../core/csv";
import { reportCsv, resultsCsv } from "../core/export";
import { count, money } from "../core/format";
import type { Analysis } from "../core/types";
import cryptoCsv from "../../data/crypto.csv?raw";
import labeledCsv from "../../data/labeled.csv?raw";
import { parseCrypto, type CryptoFile } from "../core/crypto";
import { findGroups } from "../core/groups";
import { readLabels, type Label } from "../core/metrics";
import { Crypto } from "./Crypto";
import { DataTable } from "./DataTable";
import { Detail } from "./Detail";
import { download } from "./browser";
import { CSV_TYPES, KIND, type Queue, type Selection } from "./labels";
import { Groups } from "./Groups";
import { Landing } from "./landing/Landing";
import { Made } from "./Made";
import { decide, flaggedKeys, flaggedTx, keyOf, loadMarks, MarksContext, noMarks, saveMarks, verify, type Marks } from "./marks";
import { Method } from "./Method";
import { Quality } from "./Quality";
import { Report, type ReportData } from "./Report";
import { Review } from "./Review";
import { Sidebar } from "./Sidebar";
import { Start } from "./Start";

interface Loaded { name: string; analysis: Analysis; order: string[]; skipped: ParseResult["skipped"]; labels: Map<string, Label> | null }
type View = "desk" | "groups" | "crypto" | "data" | "quality" | "method" | "report";
const DEMO = "transactions.csv", EXAMPLE = "labeled.csv";
/** Куда вернёт кнопка «Назад», если пришли не из карточки */
const PLACE: Partial<Record<View, string>> = { data: "таблица операций", groups: "группы счетов", crypto: "кошельки", quality: "качество правил" };
/** Шаг в истории браузера. back это подпись места, откуда пришли */
interface Step { file: string; view: View; selection: Selection; back?: string; report?: ReportData }
const FIRST_QUEUE: Queue = { mode: "scheme", level: "", status: "" };
/** Рабочая часть живёт по адресу #start, всё остальное открывает титульную страницу */
const atWork = () => location.hash.startsWith("#start");

export function App() {
  const [file, setFile] = useState<Loaded | null>(null);
  const [error, setError] = useState<string>();
  const [view, setView] = useState<View>("desk");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [marks, setMarks] = useState<Marks>(noMarks);
  const [report, setReport] = useState<ReportData | null>(null);
  const [review, setReview] = useState(false);
  const [groupId, setGroupId] = useState<string>();
  const [crypto, setCrypto] = useState<{ name: string; file: CryptoFile } | null>(null);
  const [walletId, setWalletId] = useState<string>();
  const [queue, setQueue] = useState<Queue>(FIRST_QUEUE);
  const [work, setWork] = useState(atWork);
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    history.scrollRestoration = "manual"; // после обновления страницы шторка открывает титул, а не середину
    const change = () => { setIntro(false); setWork(atWork()); scrollTo(0, 0); };
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);

  function open(name: string, text: string, startView: View = "desk") {
    const parsed = parseTransactions(text);
    if (parsed.error) { setError(parsed.error); return; }
    const analysis = analyze(parsed.txs);
    setError(undefined);
    setFile({ name, analysis, order: parsed.txs.map((t) => t.id), skipped: parsed.skipped, labels: readLabels(text) });
    setGroupId(undefined); setCrypto(null); setWalletId(undefined);
    setMarks(loadMarks(name, analysis)); setReview(false);
    const first: Selection = analysis.schemes[0] ? { type: "scheme", id: analysis.schemes[0].id } : { type: "tx", id: analysis.txs[0].id };
    setSelection(first); setView(startView); setQueue({ ...FIRST_QUEUE, mode: first.type });
    history.replaceState({ file: name, view: startView, selection: first } satisfies Step, "");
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
      setSelection(s.selection); if (s.report) setReport(s.report); setView(s.view);
    };
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, [file]);
  const high = useMemo(() => (file ? [...file.analysis.txScores.values()].filter((s) => s.level === "high").length : 0), [file]);

  const groups = useMemo(() => (file ? findGroups(file.analysis) : []), [file]);

  if (!work) return <Landing intro={intro} onIntroEnd={() => setIntro(false)} onStart={() => { location.hash = "start"; }} />;
  if (!file || !selection) return <Start onFile={openFile} onDemo={() => open(DEMO, demoCsv)} error={error} />;

  const { analysis } = file;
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
    history.pushState({ file: file.name, view: "desk", selection: s, back: PLACE[view] ?? title(selection) } satisfies Step, "");
    setSelection(s); setView("desk"); reveal();
  };
  const show = (v: View) => { history.replaceState({ file: file.name, view: v, selection } satisfies Step, ""); setView(v); };
  /** Из карточки счёта в его группу, «Назад» в браузере вернёт к счёту */
  const openGroup = (account: string) => {
    history.pushState({ file: file.name, view: "groups", selection } satisfies Step, "");
    setGroupId(groups.find((g) => g.accounts.includes(account))?.id); setView("groups"); scrollTo(0, 0);
  };
  const openCrypto = (name: string, text: string) => { setCrypto({ name, file: parseCrypto(text) }); setWalletId(undefined); };
  const focusQueue = (q: Queue) => { setQueue(q); show("desk"); };
  const step = history.state as Step | null, back = step?.file === file.name && view === "desk" ? step.back : undefined;
  const change = (next: Marks) => { setMarks(next); saveMarks(file.name, next); };
  /** Краткий отчёт открывается отдельной страницей, «Назад» возвращает туда, откуда пришли */
  const openReport = (title: string, txIds: string[]) => {
    const data = { title, txIds };
    history.pushState({ file: file.name, view: "report", selection, report: data } satisfies Step, "");
    setReport(data); setView("report"); setReview(false); scrollTo(0, 0);
  };
  const flagged = flaggedKeys(marks), reportFlagged = () => openReport(`Отмечено для проверки: ${flagged.length}`, flaggedTx(marks, analysis, file.order));
  const csv = (name: string, ids: string[]) => download(name, reportCsv(analysis, ids));
  const flaggedMode = (["scheme", "tx", "account"] as const).find((m) => flagged.some((f) => f.startsWith(`${m}:`))) ?? queue.mode;
  const tab = (v: View, label: string) => <button aria-current={view === v ? "page" : undefined} onClick={() => show(v)}>{label}</button>;

  return (
    <MarksContext.Provider value={marks}><div className="work">
      <header className="top no-print">
        <a className="brand" href="#">TRACE Lite</a>
        <nav aria-label="Разделы">{tab("desk", "Расследование")}{tab("groups", "Группы")}{tab("crypto", "Кошельки")}{tab("data", "Данные")}{tab("quality", "Качество")}{tab("method", "Как считается риск")}</nav>
        <div className="top-actions">
          <button className="on-dark" onClick={() => download("results.csv", resultsCsv(analysis, file.order))}>Скачать results.csv</button>
          <label className="on-dark">Загрузить CSV<input type="file" accept={CSV_TYPES} onChange={(e) => { const f = e.target.files?.[0]; if (f) openFile(f); e.target.value = ""; }} /></label>
        </div>
      </header>
      <div className="strip no-print">
        <span><b>{file.name}</b></span><span>Операций <b>{analysis.txs.length}</b></span><span>Счетов <b>{analysis.accounts.size}</b></span><span>Оборот <b>{money(analysis.totalAmount)}</b></span>
        <button className="link" onClick={() => focusQueue({ mode: "tx", level: "high", status: "" })}>Высокий риск: {count(high, "операция", "операции", "операций")}</button>
        <button className="link" disabled={!flagged.length} onClick={() => focusQueue({ mode: flaggedMode, level: "", status: "flagged" })}>Отмечено для проверки: {flagged.length}</button>
        {flagged.length > 0 && view !== "report" && <button className="link" onClick={reportFlagged}>Краткий отчёт по отмеченному</button>}
      </div>
      {error && <p className="notice error no-print" role="alert">{error} Открыт прежний файл. <button className="link" onClick={() => setError(undefined)}>Закрыть</button></p>}
      {file.skipped.length > 0 && (
        <details className="notice no-print"><summary>Пропустили {count(file.skipped.length, "строку", "строки", "строк")} с ошибками</summary>
          <ul>{file.skipped.slice(0, 20).map((s) => <li key={s.line}>Строка {s.line}: {s.reason}</li>)}</ul></details>
      )}
      {view === "desk" && (
        <main className="desk">
          <Sidebar key={file.name} analysis={analysis} selection={selection} marks={marks} queue={queue} onQueue={setQueue} onSelect={pick} onReview={() => setReview(true)} />
          <Detail analysis={analysis} fileName={file.name} selection={selection} marks={marks} back={back} onGroup={openGroup} onBack={() => history.back()} onSelect={follow} onDecide={(d) => change(decide(marks, keyOf(selection), d))} onVerify={(id, why) => change(verify(marks, id, why))} onReport={openReport} onCsv={(ids) => csv(`trace-${selection.id}.csv`, ids)} />
        </main>
      )}
      {/* Таблица не закрывается, чтобы после возврата остались фильтры и страница */}
      <div hidden={view !== "data"}><DataTable analysis={analysis} onOpen={follow} onCsv={(ids) => csv("trace-operations.csv", ids)} /></div>
      {view === "groups" && <Groups analysis={analysis} groups={groups} chosen={groupId} onChoose={setGroupId} onOpen={follow} onReport={openReport} />}
      {view === "crypto" && <Crypto analysis={analysis} loaded={crypto} chosen={walletId} onChoose={setWalletId} onFile={openCrypto} onDemo={file.name === DEMO ? () => openCrypto("crypto.csv", cryptoCsv) : undefined} onOpen={follow} />}
      {view === "quality" && <Quality analysis={analysis} labels={file.labels} example={file.name === EXAMPLE} onExample={() => { open(EXAMPLE, labeledCsv, "quality"); scrollTo(0, 0); }} onDemo={() => open(DEMO, demoCsv)} onOpen={follow} />}
      {view === "method" && <Method />}
      {view === "report" && report && <Report analysis={analysis} fileName={file.name} data={report} onBack={() => history.back()} onCsv={() => csv("trace-report.csv", report.txIds)} />}
      {review && <Review analysis={analysis} marks={marks} onDecide={(k, d) => change(decide(marks, k, d))} onReport={reportFlagged} onOpen={(s) => { setReview(false); follow(s); }} onClose={() => setReview(false)} />}
      <Made />
    </div></MarksContext.Provider>
  );
}
