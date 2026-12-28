import { useMemo } from "react";
import { count, money } from "../core/format";
import { groupGraph, type Group } from "../core/groups";
import { levelOf } from "../core/score";
import type { Analysis } from "../core/types";
import { KIND, type Selection } from "./labels";
import { MarksContext, Verified } from "./marks";
import { MoneyMap } from "./MoneyMap";
import { Risk } from "./Risk";
import { TxTable } from "./TxTable";

/** Сообщества: счета, которые связаны подозрительными переводами, даже если попали в разные схемы. */
export function Groups({ analysis: a, groups, chosen, onChoose, onOpen, onReport }: {
  analysis: Analysis; groups: Group[]; chosen?: string; onChoose: (id: string) => void; onOpen: (s: Selection) => void; onReport: (title: string, txIds: string[]) => void;
}) {
  const group = groups.find((g) => g.id === chosen) ?? groups[0];
  const graph = useMemo(() => group && groupGraph(a, group), [a, group]);
  if (!group) return <main className="page narrow"><h1>Группы связанных счетов</h1><p className="lead">В этом файле нет операций с высоким риском, поэтому групп нет.</p></main>;
  const row = (g: Group) => <><b>{count(g.accounts.length, "счёт", "счёта", "счетов")}</b><span>{money(g.total)}</span></>;
  return (
    <main className="pair">
      <section className="panel no-print" aria-label="Список групп">
        <p className="pair-head">Групп: {groups.length}. Счета в одной группе связаны переводами с высоким риском, напрямую или через других.</p>
        <ul className="list">{groups.map((g) => (
          <li key={g.id}><button data-row aria-current={g === group} onClick={() => onChoose(g.id)}>
            <Risk score={{ score: g.score, level: levelOf(g.score) }} />
            <span className="item"><span className="item-top">{row(g)}</span><span className="item-text">{g.accounts.join(", ")}</span></span>
          </button></li>
        ))}</ul>
      </section>
      <div className="pair-main">
        <header className="detail-head">
          <div><h1>Группа из {count(group.accounts.length, "счёта", "счетов", "счетов")}</h1>
            <p className="lead">{count(group.txIds.length, "подозрительная операция", "подозрительные операции", "подозрительных операций")}, сумма всех переводов {money(group.total)}. Одни и те же деньги могли пройти через несколько счетов.</p></div>
          <div className="actions no-print"><button className="secondary" onClick={() => onReport(`Группа из ${count(group.accounts.length, "счёта", "счетов", "счетов")}`, group.txIds)}>Краткий отчёт</button></div>
        </header>
        <MarksContext.Consumer>{(m) => <MoneyMap graph={graph} verified={m.verified} onAccount={(id) => onOpen({ type: "account", id })} onEdge={(e) => onOpen({ type: "tx", id: e.txIds[0] })} />}</MarksContext.Consumer>
        <section className="panel"><h2>Схемы в группе</h2>
          <ul className="tags">{group.schemeIds.map((id) => { const s = a.schemes.find((x) => x.id === id)!; return <li key={id}><button className="link" onClick={() => onOpen({ type: "scheme", id })}>{KIND[s.kind]}</button>{money(s.total)}</li>; })}</ul></section>
        <section className="panel"><h2>Счета в группе</h2>
          <ul className="tags">{group.accounts.map((id) => <li key={id}><span><button className="link" onClick={() => onOpen({ type: "account", id })}>{id}</button><Verified id={id} /></span><Risk score={a.accounts.get(id)!.score} /></li>)}</ul></section>
        <section className="panel flush"><h2>Операции в группе</h2><TxTable analysis={a} txIds={group.txIds} onSelect={onOpen} /></section>
        <p className="ethic">Попасть в группу можно и случайно: например, если счёт стал жертвой. Решение принимает аналитик.</p>
      </div>
    </main>
  );
}
