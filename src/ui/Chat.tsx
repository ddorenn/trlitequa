import { useEffect, useRef, useState } from "react";
import { accountFacts, checkPoints, type Point, type Turn } from "../core/facts";
import type { Analysis } from "../core/types";

interface Message { question: string; points: Point[]; dropped: number }
const READY = ["Объясни этот счёт", "Почему такой риск?", "Куда ушли деньги?", "Что спросить у клиента?"];
const OFFLINE = "ИИ сейчас недоступен. В карточке счёта есть справка, она работает без ИИ.";
const ERRORS: Record<string, string> = {
  not_configured: "ИИ ещё не подключён. В карточке счёта есть справка, она работает без ИИ.",
  busy: "Бесплатный лимит запросов к ИИ исчерпан. Подождите минуту и отправьте вопрос ещё раз.",
};
/** Разговоры живут до перезагрузки страницы. Ключ это признаки счёта, поэтому разные файлы не путаются */
const chats = new Map<string, Message[]>();

/** Чат про один счёт. Каждый вопрос уходит только по нажатию, ответ сверяем с данными счёта. */
export function Chat({ analysis, account, onOpen, onClose }: { analysis: Analysis; account: string; onOpen: (txId: string) => void; onClose: () => void }) {
  const [facts] = useState(() => accountFacts(analysis, account)), key = JSON.stringify(facts);
  const [messages, setMessages] = useState<Message[]>(() => chats.get(key) ?? []);
  const [text, setText] = useState(""), [waiting, setWaiting] = useState<string | null>(null), [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null), end = useRef<HTMLDivElement>(null), stop = useRef<AbortController | null>(null);
  useEffect(() => { dialog.current!.showModal(); return () => stop.current?.abort(); }, []);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages, waiting, error]);

  const ask = async (raw: string) => {
    const question = raw.trim();
    if (!question || waiting) return;
    const abort = new AbortController(), history: Turn[] = messages.slice(-3).map(({ question, points }) => ({ question, answer: points.map((p) => p.text).join(" ").slice(0, 1500) }));
    const fail = (why: string) => { setWaiting(null); setError(why); setText(question); };
    stop.current = abort; setWaiting(question); setError(""); setText("");
    try {
      const r = await fetch("/api/explain", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ facts, history, question }), signal: abort.signal });
      const body = await r.json().catch(() => ({}));
      if (abort.signal.aborted) return;
      if (!r.ok || !Array.isArray(body.points)) return fail(ERRORS[body.error] ?? OFFLINE);
      const { good, dropped } = checkPoints(body.points, facts, question);
      if (!good.length) return fail("Ответ ИИ не совпал с данными счёта, поэтому мы его не показываем. Отправьте вопрос ещё раз или спросите иначе.");
      const next = [...messages, { question, points: good, dropped }];
      chats.set(key, next); setMessages(next); setWaiting(null);
    } catch { if (!abort.signal.aborted) fail(OFFLINE); }
  };

  return (
    <dialog className="review chat no-print" ref={dialog} onClose={onClose} aria-labelledby="chat-title">
      <header><span id="chat-title">ИИ-ассистент: счёт {account}</span><button className="link" onClick={() => dialog.current!.close()}>Закрыть</button></header>
      <div className="review-body" role="log" aria-label="Разговор">
        <p className="small">Отвечает только про этот счёт. С вопросом в сервис ИИ Groq уходят номер счёта, его риск-скор, суммы, признаки, номера операций и счетов, с которыми он связан. Сам файл остаётся в браузере. Не пишите в чат личные данные.</p>
        {messages.map((m, i) => (
          <div className="turn" key={i}>
            <p className="asked">{m.question}</p>
            <div className="answered"><p className="draft">Черновик для аналитика, написал ИИ</p>{m.points.map((p, j) => <div key={j}><p>{p.text}</p>{p.operations.length > 0 && <p className="ids">{[...new Set(p.operations)].map((id) => <button key={id} className="link" onClick={() => onOpen(id)}>{id}</button>)}</p>}</div>)}
              {m.dropped > 0 && <p className="small">Скрыто пунктов: {m.dropped}. Они не прошли сверку с данными счёта.</p>}</div>
          </div>
        ))}
        {waiting && <div className="turn"><p className="asked">{waiting}</p><p className="answered small">Готовит ответ…</p></div>}
        {error && <p className="error" role="alert">{error}</p>}
        <div ref={end} />
      </div>
      <footer>
        <div className="ready">{READY.filter((q) => !messages.some((m) => m.question === q)).map((q) => <button key={q} className="secondary" disabled={!!waiting} onClick={() => ask(q)}>{q}</button>)}</div>
        <form onSubmit={(e) => { e.preventDefault(); ask(text); }}>
          <input className="search" aria-label="Вопрос про счёт" placeholder="Свой вопрос про этот счёт" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} />
          <button className="primary" disabled={!text.trim() || !!waiting}>Спросить</button>
        </form>
        <p className="small">Каждый ответ ИИ это черновик: он может ошибаться, проверяйте его. Решение принимает аналитик.</p>
      </footer>
    </dialog>
  );
}
