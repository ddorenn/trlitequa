/** Решения аналитика. Хранятся только в этом браузере, отдельно для каждого файла, и на оценку риска не влияют. */
import { createContext, useContext } from "react";
import type { Analysis } from "../core/types";
import type { Selection } from "./labels";

export type Decision = "flagged" | "cleared";
export interface Marks {
  /** Ключ вида scheme:id, tx:id или account:id */
  decisions: Map<string, Decision>;
  /** Проверенные клиенты: счёт и причина, которую написал аналитик */
  verified: Map<string, string>;
}
export const DECISION: Record<Decision, string> = { flagged: "Отмечено для проверки", cleared: "Не подозрительно" };
export const keyOf = (s: Selection) => `${s.type}:${s.id}`;
export const noMarks = (): Marks => ({ decisions: new Map(), verified: new Map() });

/** Повторное нажатие снимает решение. Два решения сразу стоять не могут. */
export function decide(m: Marks, key: string, d: Decision): Marks {
  const decisions = new Map(m.decisions);
  if (decisions.get(key) === d) decisions.delete(key); else decisions.set(key, d);
  return { ...m, decisions };
}
/** Пустая причина снимает пометку: без объяснения проверенным никого не считаем */
export function verify(m: Marks, account: string, reason: string): Marks {
  const verified = new Map(m.verified), text = reason.trim();
  if (text) verified.set(account, text); else verified.delete(account);
  return { ...m, verified };
}
export const flaggedKeys = (m: Marks) => [...m.decisions].filter(([, d]) => d === "flagged").map(([k]) => k);

/** Все операции, которые относятся к отмеченному для проверки, без повторов и в порядке файла */
export function flaggedTx(m: Marks, a: Analysis, order: string[]): string[] {
  const ids = new Set<string>();
  for (const key of flaggedKeys(m)) {
    const cut = key.indexOf(":"), type = key.slice(0, cut), id = key.slice(cut + 1);
    const found = type === "scheme" ? a.schemes.find((s) => s.id === id)?.txIds : type === "account" ? a.accounts.get(id)?.txIds : [id];
    found?.forEach((t) => ids.add(t));
  }
  return order.filter((id) => ids.has(id));
}

export const pack = (m: Marks) => JSON.stringify({ decisions: [...m.decisions], verified: [...m.verified] });
/** Понимает и старый формат, где лежал только список отмеченного. Записи не из этого файла пропускает. */
export function unpack(text: string | null, a: Analysis): Marks {
  const m = noMarks();
  try {
    const raw = JSON.parse(text ?? "[]"), known = (key: string) => {
      const cut = key.indexOf(":"), id = key.slice(cut + 1);
      return { scheme: a.schemes.some((s) => s.id === id), tx: a.txById.has(id), account: a.accounts.has(id) }[key.slice(0, cut)] === true;
    };
    const decisions: [string, Decision][] = Array.isArray(raw) ? raw.map((k: string) => [k, "flagged"]) : raw.decisions;
    for (const [k, d] of decisions) if (known(k) && d in DECISION) m.decisions.set(k, d);
    if (!Array.isArray(raw)) for (const [id, why] of raw.verified) if (a.accounts.has(id) && typeof why === "string") m.verified.set(id, why);
  } catch { /* испорченную запись пропускаем */ }
  return m;
}
export function loadMarks(file: string, a: Analysis): Marks {
  try { return unpack(localStorage.getItem(`trace:${file}`), a); } catch { return noMarks(); }
}
export function saveMarks(file: string, m: Marks) {
  try { localStorage.setItem(`trace:${file}`, pack(m)); } catch { /* хранилище может быть закрыто */ }
}

export const MarksContext = createContext<Marks>(noMarks());
/** Пометка рядом с номером счёта. Оценку риска она не заменяет. */
export function Verified({ id, full }: { id: string; full?: boolean }) {
  const why = useContext(MarksContext).verified.get(id);
  return why ? <span className="verified" title={`Клиент проверен: ${why}`}>{full ? `проверен: ${why}` : "проверен"}</span> : null;
}
