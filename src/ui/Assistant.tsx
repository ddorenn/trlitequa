import { useEffect, useRef, useState } from "react";
import { accountFacts, checkPoints, type Point } from "../core/facts";
import type { Analysis } from "../core/types";

type State = { is: "idle" } | { is: "wait" } | { is: "error"; text: string } | { is: "done"; points: Point[]; dropped: number };
const ERRORS: Record<string, string> = {
  not_configured: "ИИ-ассистент ещё не подключён. Пользуйтесь справкой ниже, она работает без ИИ.",
  busy: "Бесплатный лимит запросов к ИИ сейчас исчерпан. Попробуйте позже, а пока пользуйтесь справкой ниже.",
};
/** Готовые ответы: повторный вопрос о том же счёте не тратит лимит */
const answers = new Map<string, State>();
const OFFLINE = "ИИ-ассистент сейчас недоступен. Пользуйтесь справкой ниже, она работает без ИИ.";

/** Кнопка «Объясни этот счёт». Запрос уходит только по нажатию, ответ сверяем с файлом. */
export function Assistant({ analysis, account, onOpen }: { analysis: Analysis; account: string; onOpen: (txId: string) => void }) {
  const [state, setState] = useState<State>(() => answers.get(JSON.stringify(accountFacts(analysis, account))) ?? { is: "idle" }), stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  const ask = async () => {
    const facts = accountFacts(analysis, account), abort = new AbortController();
    stop.current = abort; setState({ is: "wait" });
    try {
      const r = await fetch("/api/explain", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(facts), signal: abort.signal });
      const body = await r.json().catch(() => ({}));
      if (abort.signal.aborted) return;
      if (!r.ok || !Array.isArray(body.points)) { setState({ is: "error", text: ERRORS[body.error] ?? OFFLINE }); return; }
      const { good, dropped } = checkPoints(body.points, facts);
      if (good.length) answers.set(JSON.stringify(facts), { is: "done", points: good, dropped });
      setState(good.length ? { is: "done", points: good, dropped } : { is: "error", text: "Ответ ИИ не совпал с данными файла, поэтому мы его не показываем. Попробуйте ещё раз." });
    } catch { if (!abort.signal.aborted) setState({ is: "error", text: OFFLINE }); }
  };
  return (
    <section className={`panel assistant ${state.is === "done" ? "" : "no-print"}`}>
      <h2>ИИ-ассистент</h2>
      {state.is !== "done" && <>
        <p className="small">По нажатию отправим в сервис ИИ Groq номер счёта, его риск-скор, суммы, признаки и номера операций. Сам файл останется в браузере.</p>
        <button className="secondary" disabled={state.is === "wait"} onClick={ask}>{state.is === "wait" ? "Пишет справку…" : "Объясни этот счёт"}</button>
      </>}
      <div role="status">{state.is === "error" && <p>{state.text}</p>}
        {state.is === "done" && <ol>{state.points.map((p, i) => <li key={i}>{p.text}{p.operations.length > 0 && <span className="ids">{p.operations.map((id) => <button key={id} className="link" onClick={() => onOpen(id)}>{id}</button>)}</span>}</li>)}</ol>}</div>
      {state.is === "done" && <p className="small">Текст написал ИИ по посчитанным признакам. Номера операций и суммы сверены с данными счёта{state.dropped > 0 && `. Скрыто пунктов: ${state.dropped}, в них были чужие номера, суммы или обвинения`}. Проверьте перед использованием.</p>}
    </section>
  );
}
