import { clock, dayMonth, money } from "../core/format";
import type { Analysis } from "../core/types";
import type { Selection } from "./labels";
import { Verified } from "./marks";
import { Risk } from "./Risk";

/** Операции схемы или счёта. На телефоне каждая строка становится карточкой. */
export function TxTable({ analysis: a, txIds, onSelect }: { analysis: Analysis; txIds: string[]; onSelect: (s: Selection) => void }) {
  const account = (id: string) => <><button className="link" onClick={() => onSelect({ type: "account", id })}>{id}</button><Verified id={id} /></>;
  return (
    <div className="table-scroll">
      <table>
        <thead><tr><th>Операция</th><th>Время</th><th>Отправитель</th><th>Получатель</th><th className="num">Сумма</th><th>Риск</th><th>Причины</th></tr></thead>
        <tbody>{txIds.map((id) => {
          const t = a.txById.get(id)!, s = a.txScores.get(id)!;
          return <tr key={id}>
            <td><button className="link" onClick={() => onSelect({ type: "tx", id })}>{id}</button></td>
            <td className="nowrap">{dayMonth(t.timestamp)} {clock(t.timestamp)}</td><td>{account(t.from)}</td><td>{account(t.to)}</td>
            <td className="num">{money(t.amount)}</td><td><Risk score={s} /></td><td className="reasons">{s.reasons.join("; ")}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
  );
}
