import { useMemo, useState, type ReactNode } from "react";
import { accountBrief } from "../core/brief";
import { clock, count, dayMonth, duration, money } from "../core/format";
import { accountGraph, schemeGraph, type GraphEdge } from "../core/graph";
import { levelOf } from "../core/score";
import type { Analysis } from "../core/types";
import { CHANNEL, KIND, KIND_TEXT, type Selection } from "./labels";
import { Chat } from "./Chat";
import { MoneyMap } from "./MoneyMap";
import { DECISION, Verified, type Decision, type Marks } from "./marks";
import { Risk } from "./Risk";
import { TxTable } from "./TxTable";

/** Частые причины, чтобы не печатать каждый раз */
const REASONS = ["регулярные выплаты", "зарплата", "документы проверены"];

interface Props {
  analysis: Analysis; fileName: string; selection: Selection; marks: Marks; back?: string; onGroup: (account: string) => void;
  onBack: () => void; onSelect: (s: Selection) => void; onDecide: (d: Decision) => void; onVerify: (account: string, reason: string) => void; onReport: (title: string, txIds: string[]) => void; onCsv: (txIds: string[]) => void;
}

/** Главная панель: выбранная схема, операция или счёт. Слева путь денег и операции, справа оценка и сведения. */
export function Detail({ analysis: a, fileName, selection, marks, back, onGroup, onBack, onSelect, onDecide, onVerify, onReport, onCsv }: Props) {
  const [chat, setChat] = useState(false);
  const [depth, setDepth] = useState<1 | 2>(1);
  const tx = selection.type === "tx" ? a.txById.get(selection.id)! : null;
  const account = selection.type === "account" ? a.accounts.get(selection.id)! : null;
  const scheme = selection.type === "scheme" ? a.schemes.find((s) => s.id === selection.id)! : tx ? a.schemes.find((s) => s.txIds.includes(tx.id)) : undefined;
  const center = account?.id ?? tx?.from;

  const graph = useMemo(() => (scheme ? schemeGraph(a, scheme) : accountGraph(a, center!, depth)), [a, scheme, center, depth]);
  const txIds = account ? account.txIds : scheme ? scheme.txIds : [tx!.id];
  const score = account ? account.score : tx ? a.txScores.get(tx.id)! : { score: scheme!.score, level: levelOf(scheme!.score) };
  const reasons = account ? account.score.reasons : tx ? a.txScores.get(tx.id)!.reasons : [KIND_TEXT[scheme!.kind]];
  const related = account ? a.schemes.filter((s) => account.schemeIds.includes(s.id))
    : scheme && !tx ? a.schemes.filter((s) => s !== scheme && Object.keys(s.roles).some((id) => id in scheme.roles && s.accountWeights[id] >= 0.45 && scheme.accountWeights[id] >= 0.25)) : [];
  const group = account && a.communities.find((c) => c.includes(account.id));

  const openEdge = (e: GraphEdge) => {
    const top = [...e.txIds].sort((x, y) => a.txScores.get(y)!.score - a.txScores.get(x)!.score)[0];
    onSelect({ type: "tx", id: top });
  };
  const toAccount = (id: string) => <><button className="link" onClick={() => onSelect({ type: "account", id })}>{id}</button><Verified id={id} /></>;
  const decision = marks.decisions.get(`${selection.type}:${selection.id}`), name = account ? `Счёт ${account.id}` : tx ? `Операция ${tx.id}` : KIND[scheme!.kind];
  const when = (t: string) => `${dayMonth(t)} в ${clock(t)}`;

  let facts: [string, ReactNode][];
  if (tx) facts = [["Сумма", money(tx.amount)], ["Время", when(tx.timestamp)], ["Отправитель", toAccount(tx.from)], ["Получатель", toAccount(tx.to)],
    ["Канал", CHANNEL[tx.channel] ?? tx.channel], ["Город", tx.city || "не указан"], ["Возраст счёта отправителя", count(tx.senderAge, "день", "дня", "дней")]];
  else if (account) facts = [["Получил", money(account.received)], ["Отправил", money(account.sent)], ["Операций", account.txIds.length],
    ...(group ? [["Связанных счетов в группе", <button className="link" onClick={() => onGroup(account.id)}>{group.length}</button>] as [string, ReactNode]] : [])];
  else {
    const txs = scheme!.txIds.map((id) => a.txById.get(id)!).sort((x, y) => x.time - y.time), first = txs[0], last = txs.at(-1)!;
    facts = [["Сумма", money(scheme!.total)], ["Операций", txs.length], ["Счетов", Object.keys(scheme!.roles).length], ["Начало", when(first.timestamp)],
      ...(txs.length > 1 ? [["Длительность", duration(last.time - first.time)] as [string, ReactNode]] : [])];
  }

  return (
    <article className="detail" key={`${selection.type}:${selection.id}`}>
      <p className="print-only">Отчёт TRACE Lite. Файл {fileName}, сформирован {new Date().toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" })}</p>
      <header className="detail-head">
        <div>
          {back && <button className="link back no-print" onClick={onBack}>Назад: {back}</button>}
          <h1>{name}</h1>
          <p className="lead">{tx ? `${money(tx.amount)} со счёта ${tx.from} на счёт ${tx.to}` : account ? (related.length ? `Участвует в ${count(related.length, "схеме", "схемах", "схемах")}` : "В подозрительных схемах не найден") : scheme!.summary}</p>
        </div>
        <div className="actions no-print">
          <button className={decision === "flagged" ? "primary on" : "primary"} aria-pressed={decision === "flagged"} onClick={() => onDecide("flagged")}>{decision === "flagged" ? DECISION.flagged : "Отметить для проверки"}</button>
          <button className={decision === "cleared" ? "secondary on" : "secondary"} aria-pressed={decision === "cleared"} onClick={() => onDecide("cleared")}>{DECISION.cleared}</button>
          {account && <button className="secondary" onClick={() => setChat(true)}>Спросить ИИ</button>}
          <button className="secondary" onClick={() => onReport(name, tx ? [tx.id] : txIds)}>Краткий отчёт</button>
          <button className="secondary" onClick={() => window.print()}>Отчёт в PDF</button>
          <button className="secondary" onClick={() => onCsv(txIds)}>Отчёт в CSV</button>
        </div>
      </header>

      {chat && account && <Chat analysis={a} account={account.id} onClose={() => setChat(false)} onOpen={(id) => { setChat(false); onSelect({ type: "tx", id }); }} />}

      <div className="detail-grid">
        <aside className="summary">
          <section className="panel">
            <Risk score={score} big />
            <h2>{scheme && !tx ? "Чем подозрительна" : "Почему такая оценка"}</h2>
            <ul className="why">{reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          </section>
          <section className="panel">
            <h2>Сведения</h2>
            <dl className="facts-list">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          </section>
          {account && <Client key={account.id} reason={marks.verified.get(account.id)} onSave={(why) => onVerify(account.id, why)} />}
          {scheme && !tx && (
            <section className="panel">
              <h2>Счета в схеме</h2>
              <ul className="roles">{Object.entries(scheme.roles).sort(([x], [y]) => a.accounts.get(y)!.score.score - a.accounts.get(x)!.score.score).map(([id, role]) => (
                <li key={id}><span>{toAccount(id)}<span className="role-text">{role}</span></span><Risk score={a.accounts.get(id)!.score} /></li>
              ))}</ul>
            </section>
          )}
          {related.length > 0 && (
            <section className="panel no-print">
              <h2>{account ? "Схемы с этим счётом" : "Те же счета в других схемах"}</h2>
              <ul className="roles">{related.map((s) => <li key={s.id}><span><button className="link" onClick={() => onSelect({ type: "scheme", id: s.id })}>{KIND[s.kind]}</button><span className="role-text">{money(s.total)}</span></span><Risk score={{ score: s.score, level: levelOf(s.score) }} /></li>)}</ul>
            </section>
          )}
          {tx && scheme && (
            <section className="panel no-print">
              <h2>Входит в схему</h2>
              <button className="link" onClick={() => onSelect({ type: "scheme", id: scheme.id })}>{KIND[scheme.kind]}</button>
              <p className="role-text">{scheme.summary}</p>
            </section>
          )}
        </aside>

        <div className="detail-main">
          <MoneyMap graph={graph} selectedTx={tx?.id} onAccount={(id) => onSelect({ type: "account", id })} onEdge={openEdge} verified={marks.verified}
            tools={!scheme && <span className="switch small-switch" role="group" aria-label="Глубина графа">
              <button aria-pressed={depth === 1} onClick={() => setDepth(1)}>1 шаг</button><button aria-pressed={depth === 2} onClick={() => setDepth(2)}>2 шага</button>
            </span>} />

          {account && (
            <section className="panel brief">
              <h2>Справка по счёту</h2>
              <p className="small">Черновик для аналитика. Собран автоматически из признаков, проверьте перед использованием.</p>
              {accountBrief(a, account.id).map((l) => <p key={l}>{l}</p>)}
            </section>
          )}

          {!tx && (
            <section className="panel flush">
              <h2>{account ? "Операции счёта" : "Операции в схеме"}</h2>
              <TxTable analysis={a} txIds={txIds} onSelect={onSelect} />
            </section>
          )}
          <p className="ethic">Риск-скор показывает, что стоит проверить. Он не доказывает вину. Решение принимает аналитик.</p>
        </div>
      </div>
    </article>
  );
}

/** Пометка о проверенном клиенте. Ставит её только аналитик и только с причиной. */
function Client({ reason, onSave }: { reason?: string; onSave: (reason: string) => void }) {
  const [text, setText] = useState("");
  if (reason) return (
    <section className="panel">
      <h2>Клиент проверен</h2>
      <p>{reason}</p>
      <p className="small">Пометку поставил аналитик. Оценка риска от неё не меняется.</p>
      <button className="link no-print" onClick={() => { setText(reason); onSave(""); }}>Убрать пометку</button>
    </section>
  );
  return (
    <section className="panel no-print">
      <h2>Проверка клиента</h2>
      <form className="client" onSubmit={(e) => { e.preventDefault(); onSave(text); }}>
        <label htmlFor="client-why">Почему операции этого клиента в порядке</label>
        <input id="client-why" className="search" value={text} maxLength={80} onChange={(e) => setText(e.target.value)} placeholder="Например, регулярные выплаты" />
        <div className="client-ready">{REASONS.map((r) => <button type="button" className="link" key={r} onClick={() => setText(r)}>{r}</button>)}</div>
        <button className="secondary" disabled={!text.trim()}>Отметить как проверенного</button>
      </form>
      <p className="small">Пометка появится рядом со счётом. Оценка риска не изменится.</p>
    </section>
  );
}
