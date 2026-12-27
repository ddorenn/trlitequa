/** Короткая справка по счёту. Собирается только из посчитанных признаков, без внешних сервисов. */
import { count, money } from "./format";
import type { Analysis } from "./types";

export function accountBrief(a: Analysis, id: string): string[] {
  const acc = a.accounts.get(id)!, schemes = a.schemes.filter((s) => acc.schemeIds.includes(s.id));
  const lines = [`За период счёт получил ${money(acc.received)} и отправил ${money(acc.sent)}, всего ${count(acc.txIds.length, "операция", "операции", "операций")}.`];
  for (const s of schemes) lines.push(`${s.summary} Роль счёта: ${s.roles[id]}. Операции: ${s.txIds.filter((t) => acc.txIds.includes(t)).join(", ")}.`);
  if (!schemes.length) lines.push("В подозрительных схемах счёт не найден.");
  else if (acc.score.level !== "high") lines.push("Счёт связан со схемой, но мог оказаться в ней случайно или быть жертвой.");
  lines.push(schemes.length
    ? "Что уточнить: знает ли владелец получателей, зачем переводил деньги, не терял ли карту или доступ к приложению."
    : "Дополнительная проверка по этим данным не нужна.");
  return lines;
}
