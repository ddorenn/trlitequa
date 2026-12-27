/** Правила для одной операции: сумма, получатель, время, возраст счёта. */
import { median, type Context } from "./context";
import { clock, count, money, plural } from "./format";
import { isNight } from "./schemes";
import type { Finding, Tx } from "./types";

/** Обычная сумма счёта. Если истории мало, берём обычную сумму по всему файлу. */
function usualAmount(ctx: Context, tx: Tx) {
  const others = (ctx.out.get(tx.from) ?? []).filter((t) => t !== tx).map((t) => t.amount);
  return others.length >= 3
    ? { value: median(others), note: "для этого счёта" }
    : { value: ctx.medianAmount, note: "по файлу" };
}

export function checkSingle(ctx: Context, tx: Tx): Finding[] {
  const findings: Finding[] = [];
  const usual = usualAmount(ctx, tx), ratio = tx.amount / usual.value;
  const toShop = ctx.shops.has(tx.to);

  if (ratio >= 8 && tx.amount >= ctx.largeAmount) {
    const text = `сумма в ${Math.round(ratio)}\u00a0${plural(Math.round(ratio), "раз", "раза", "раз")} выше обычной ${usual.note} (${money(usual.value)})`;
    findings.push(toShop && !isNight(tx)
      ? { rule: "amount", weight: 0.5, strong: false, text: `${text}, но получатель похож на магазин: возможно, крупная покупка` }
      : { rule: "amount", weight: 0.63, strong: true, text });
  } else if (ratio >= 4) {
    findings.push({ rule: "amount", weight: toShop ? 0.2 : 0.35, strong: false, text: `сумма в ${ratio.toFixed(1).replace(".", ",")}\u00a0раза выше обычной ${usual.note}` });
  }

  const before = (ctx.out.get(tx.from) ?? []).filter((t) => t.time < tx.time);
  if (before.length && !toShop && !before.some((t) => t.to === tx.to)) {
    findings.push({ rule: "newReceiver", weight: ratio >= 4 ? 0.25 : 0.04, strong: false, text: "новый получатель: раньше счёт ему не переводил" });
  }
  if (isNight(tx)) findings.push({ rule: "night", weight: 0.12, strong: false, text: `перевод в ${clock(tx.timestamp)} ночи` });
  if (tx.senderAge < 30 && tx.amount >= ctx.largeAmount) {
    findings.push({ rule: "newAccount", weight: 0.3, strong: false, text: `счёту всего ${count(tx.senderAge, "день", "дня", "дней")}, а сумма уже крупная` });
  }
  return findings;
}
