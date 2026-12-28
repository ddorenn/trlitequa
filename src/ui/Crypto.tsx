import { useMemo } from "react";
import { linkWallets, matchText, walletGraph, type CryptoFile } from "../core/crypto";
import { clock, count, dayMonth, duration, money } from "../core/format";
import type { Analysis } from "../core/types";
import { CSV_TYPES, type Selection } from "./labels";
import { MarksContext, Verified } from "./marks";
import { MoneyMap } from "./MoneyMap";
import { Risk } from "./Risk";

/** Второй файл с крипто-переводами и возможные связи кошельков со счетами. */
export function Crypto({ analysis: a, loaded, chosen, onChoose, onFile, onDemo, onOpen }: {
  analysis: Analysis; loaded: { name: string; file: CryptoFile } | null; chosen?: string; onChoose: (id: string) => void;
  onFile: (name: string, text: string) => void; onDemo?: () => void; onOpen: (s: Selection) => void;
}) {
  const ok = loaded && !loaded.file.error ? loaded.file : null;
  const wallets = useMemo(() => (ok ? linkWallets(a, ok.transfers) : []), [a, ok]);
  const linked = wallets.filter((w) => w.matches.length), wallet = wallets.find((w) => w.id === chosen) ?? wallets[0];
  const graph = useMemo(() => wallet && walletGraph(a, wallet), [a, wallet]);
  const upload = (cls: string) => <label className={cls}>Загрузить крипто-CSV<input type="file" accept={CSV_TYPES} onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(f.name, await f.text().catch(() => "")); }} /></label>;

  if (!ok) return (
    <main className="page narrow">
      <h1>Связь счетов с кошельками</h1>
      <p className="lead">Загрузите второй CSV с крипто-переводами. TRACE найдёт кошельки, которые получили почти ту же сумму вскоре после перевода с банковского счёта.</p>
      {loaded?.file.error && <p className="error" role="alert">{loaded.name}: {loaded.file.error}</p>}
      <div className="actions">{upload("primary")}{onDemo && <button className="secondary" onClick={onDemo}>Открыть учебный пример</button>}</div>
      <section className="panel"><h2>Какой нужен файл</h2>
        <p>Обязательные колонки: кошелёк (wallet), сумма в тенге (amount), время (timestamp). Можно добавить from_wallet, чтобы увидеть, куда деньги ушли дальше. Подходят только учебные данные, к реальной сети TRACE не подключается.</p></section>
    </main>
  );
  return (
    <main className="pair">
      <section className="panel no-print" aria-label="Список кошельков">
        <div className="pair-head"><span>{loaded!.name}: {count(ok.transfers.length, "перевод", "перевода", "переводов")}, {count(wallets.length, "кошелёк", "кошелька", "кошельков")}. Возможная связь со счетами у {linked.length}.{ok.skipped.length > 0 && ` Пропущено строк с ошибками: ${ok.skipped.length}.`}</span>{upload("secondary")}</div>
        <ul className="list">{wallets.map((w) => (
          <li key={w.id}><button data-row className="plain-row" aria-current={w === wallet} onClick={() => onChoose(w.id)}>
            <span className="item"><span className="item-top"><b>{w.id}</b><span>{money(w.received)}</span></span>
              <span className="item-text">{w.accounts.length ? `Возможно, связан: ${w.accounts.map((x) => x.id).join(", ")}` : "Связей со счетами не найдено"}</span></span>
          </button></li>
        ))}</ul>
      </section>
      <div className="pair-main">
        <header><h1>{wallet.id}</h1><p className="lead">Получил {money(wallet.received)}, {count(wallet.transfers.length, "перевод", "перевода", "переводов")}.{wallet.next.length > 0 && ` Переслал дальше ${money(wallet.next.reduce((n, t) => n + t.amount, 0))}.`}</p></header>
        {graph.edges.length > 0 && <MarksContext.Consumer>{(m) => <MoneyMap graph={graph} verified={m.verified} wallets={new Set(wallets.map((w) => w.id))}
          onAccount={(id) => (a.accounts.has(id) ? onOpen({ type: "account", id }) : onChoose(id))} onEdge={(e) => (e.txIds.length ? onOpen({ type: "tx", id: e.txIds[0] }) : onChoose(e.to))} />}</MarksContext.Consumer>}
        <section className="panel"><h2>Возможные связи со счетами</h2>
          {wallet.matches.length ? <div className="table-scroll"><table>
            <thead><tr><th>Счёт</th><th>Операция</th><th>Ушло со счёта</th><th>Пришло на кошелёк</th><th>Разница</th><th>Насколько надёжно</th></tr></thead>
            <tbody>{wallet.matches.map((m) => { const t = a.txById.get(m.txId)!, fee = ((t.amount - m.transfer.amount) / t.amount) * 100; return (
              <tr key={m.transfer.id + m.txId}>
                <td><button className="link" onClick={() => onOpen({ type: "account", id: m.account })}>{m.account}</button> <Risk score={a.accounts.get(m.account)!.score} /><Verified id={m.account} /></td>
                <td><button className="link" onClick={() => onOpen({ type: "tx", id: t.id })}>{t.id}</button></td>
                <td className="nowrap">{money(t.amount)}<br /><span className="small">{dayMonth(t.timestamp)} {clock(t.timestamp)}</span></td>
                <td className="nowrap">{money(m.transfer.amount)}<br /><span className="small">{m.transfer.id}, через {duration(m.transfer.time - t.time)}</span></td>
                <td className="nowrap">{fee.toFixed(1).replace(".", ",")}%</td><td>{matchText(wallet.accounts.find((x) => x.id === m.account)!.matches, m.others)}</td>
              </tr>); })}</tbody>
          </table></div> : <p>Ни одна операция из банковского файла не подошла по сумме и времени.</p>}
        </section>
        <p className="ethic">Ищем операцию со счёта не раньше чем за час до перевода на кошелёк, сумма отличается не больше чем на 3%. Совпадение не доказывает, что кошелёк принадлежит владельцу счёта, и риск-скор не меняет.</p>
      </div>
    </main>
  );
}
