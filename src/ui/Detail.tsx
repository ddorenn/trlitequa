import { useMemo, useState } from "react";
import { accountBrief } from "../core/brief";
import { clock, count, dayMonth, money } from "../core/format";
import { accountGraph, schemeGraph, type GraphEdge } from "../core/graph";
import { levelOf } from "../core/score";
import type { Analysis } from "../core/types";
import { CHANNEL, KIND, type Selection } from "./labels";
import { MoneyMap } from "./MoneyMap";
import { Risk } from "./Risk";

interface Props {
  analysis: Analysis; selection: Selection; flagged: boolean;
  onSelect: (s: Selection) => void; onFlag: () => void; onCsv: (txIds: string[]) => void;
}

/** Главная панель: выбранная схема, операция или счёт. */
export function Detail({ analysis: a, selection, flagged, onSelect, onFlag, onCsv }: Props) {
  const [depth, setDepth] = useState<1 | 2>(1);
  const tx = selection.type === "tx" ? a.txById.get(selection.id)! : null;
  const account = selection.type === "account" ? a.accounts.get(selection.id)! : null;
  const scheme = selection.type === "scheme" ? a.schemes.find((s) => s.id === selection.id)! : tx ? a.schemes.find((s) => s.txIds.includes(tx.id)) : undefined;
  const center = account?.id ?? tx?.from;

  const graph = useMemo(() => (scheme ? schemeGraph(a, scheme) : accountGraph(a, center!, depth)), [a, scheme, center, depth]);
  const txIds = account ? account.txIds : scheme ? scheme.txIds : [tx!.id];
  const score = account ? account.score : tx ? a.txScores.get(tx.id)! : { score: scheme!.score, level: levelOf(scheme!.score) };
  const related = account ? a.schemes.filter((s) => account.schemeIds.includes(s.id))
    : scheme && !tx ? a.schemes.filter((s) => s !== scheme && Object.keys(s.roles).some((id) => id in scheme.roles && s.accountWeights[id] >= 0.45 && scheme.accountWeights[id] >= 0.25)) : [];
  const group = account && a.communities.find((c) => c.includes(account.id));

  const openEdge = (e: GraphEdge) => {
    const top = [...e.txIds].sort((x, y) => a.txScores.get(y)!.score - a.txScores.get(x)!.score)[0];
    onSelect({ type: "tx", id: top });
  };

  return (
    <article className="detail" key={`${selection.type}:${selection.id}`}>
      <header className="detail-head">
        <div>
          <h1>{account ? `Счёт ${account.id}` : tx ? `${money(tx.amount)}, операция ${tx.id}` : KIND[scheme!.kind]}</h1>
          {tx && <p className="lead">{dayMonth(tx.timestamp)} в {clock(tx.timestamp)}, {tx.from} → {tx.to}, {CHANNEL[tx.channel] ?? tx.channel}, {tx.city}</p>}
          {!tx && !account && <p className="lead">{scheme!.summary}</p>}
          {account && <p className="lead">Получил {money(account.received)}, отправил {money(account.sent)}, {count(account.txIds.length, "операция", "операции", "операций")}.{group && ` Входит в группу из ${count(group.length, "связанного счёта", "связанных счетов", "связанных счетов")}.`}</p>}
        </div>
        <Risk score={score} big />
      </header>

      <div className="actions no-print">
        <button className={flagged ? "primary on" : "primary"} aria-pressed={flagged} onClick={onFlag}>{flagged ? "Отмечено для проверки" : "Отметить для проверки"}</button>
        <button className="secondary pdf" onClick={() => window.print()}>Отчёт в PDF</button>
        <button className="secondary" onClick={() => onCsv(txIds)}>Отчёт в CSV</button>
        {!scheme && <span className="switch small-switch" role="group" aria-label="Глубина графа">
          <button aria-pressed={depth === 1} onClick={() => setDepth(1)}>1 шаг</button><button aria-pressed={depth === 2} onClick={() => setDepth(2)}>2 шага</button>
        </span>}
      </div>

      {(tx || account) && (
        <section className="why">
          <h2>Почему такая оценка</h2>
          <ul>{(tx ? a.txScores.get(tx.id)! : account!.score).reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        </section>
      )}

      <MoneyMap graph={graph} selectedTx={tx?.id} onAccount={(id) => onSelect({ type: "account", id })} onEdge={openEdge} />

      {account && (
        <section className="brief">
          <h2>Справка по счёту</h2>
          <p className="small">Черновик для аналитика. Собран автоматически из признаков, проверьте перед использованием.</p>
          {accountBrief(a, account.id).map((l) => <p key={l}>{l}</p>)}
        </section>
      )}

      {related.length > 0 && (
        <section className="no-print">
          <h2>{account ? "Схемы с этим счётом" : "Те же счета есть в других схемах"}</h2>
          <div className="chips">{related.map((s) => <button key={s.id} className="secondary" onClick={() => onSelect({ type: "scheme", id: s.id })}>{KIND[s.kind]}, {money(s.total)}</button>)}</div>
        </section>
      )}

      {tx && scheme && (
        <p className="no-print"><button className="secondary" onClick={() => onSelect({ type: "scheme", id: scheme.id })}>Открыть всю схему: {KIND[scheme.kind].toLowerCase()}</button></p>
      )}

      {!tx && (
        <section>
          <h2>{account ? "Операции счёта" : "Операции в схеме"}</h2>
          <div className="table-scroll">
            <table>
              <thead><tr><th>Операция</th><th>Время</th><th>Откуда и куда</th><th className="num">Сумма</th><th>Риск</th><th>Причины</th></tr></thead>
              <tbody>{txIds.map((id) => {
                const t = a.txById.get(id)!, s = a.txScores.get(id)!;
                return <tr key={id}>
                  <td><button className="link" onClick={() => onSelect({ type: "tx", id })}>{id}</button></td>
                  <td className="nowrap">{dayMonth(t.timestamp)} {clock(t.timestamp)}</td><td className="nowrap">{t.from} → {t.to}</td>
                  <td className="num">{money(t.amount)}</td><td><Risk score={s} /></td><td className="reasons">{s.reasons.join("; ")}</td>
                </tr>;
              })}</tbody>
            </table>
          </div>
        </section>
      )}
      <p className="ethic">Риск-скор показывает, что стоит проверить. Он не доказывает вину. Решение принимает аналитик.</p>
    </article>
  );
}
