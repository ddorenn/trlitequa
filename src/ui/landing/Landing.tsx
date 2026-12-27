import { useEffect, useRef, useState, type CSSProperties } from "react";
import { money } from "../../core/format";
import { Made } from "../Made";
import { background, createScene, isDark } from "./scene";
import { clamp, END, FIELD, FOUND, hopRange, HOPS, HUMAN, OPERATIONS, PIN_END, ramp, REASONS, SCORE, STILLS, visibility, type Point } from "./story";
import "./landing.css";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Шторка: надпись разрезана по шву и расходится вместе со створками. */
function Curtain({ onOpen, onGone }: { onOpen: () => void; onGone: () => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const go = () => setOpen(true), timer = setTimeout(go, still() ? 1200 : 2300);
    // Клавиша открывает шторку, но не прокручивает страницу под ней
    const key = (e: KeyboardEvent) => { if ([" ", "Enter", "ArrowDown", "PageDown", "End"].includes(e.key)) e.preventDefault(); go(); };
    addEventListener("keydown", key);
    return () => { clearTimeout(timer); removeEventListener("keydown", key); };
  }, []);
  useEffect(() => {
    if (!open) return;
    onOpen();
    const timer = setTimeout(onGone, still() ? 0 : 1150);
    return () => clearTimeout(timer);
  }, [open]);
  const mark = <span className="l-mark"><span>Trace Lite</span><i>by Lingua</i></span>;
  return (
    <div className={`l-curtain ${open ? "open" : ""}`} aria-hidden="true" onClick={() => setOpen(true)}>
      <div className="l-panel">{mark}</div><div className="l-panel right">{mark}</div>
    </div>
  );
}

/** Подпись сцены. Заголовок выезжает из-под строки по мере прокрутки. */
function Caption({ range, title, children, className = "" }: { range: readonly [number, number]; title: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={`l-caption ${className}`} data-from={range[0]} data-to={range[1]}>
      <h2><span>{title}</span></h2>
      <div className="l-body">{children}</div>
    </div>
  );
}

export function Landing({ intro, onIntroEnd, onStart }: { intro: boolean; onIntroEnd: () => void; onStart: () => void }) {
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), start = useRef<HTMLButtonElement>(null);
  const opened = useRef(!intro), leaving = useRef(false);

  useEffect(() => {
    document.documentElement.classList.toggle("l-locked", intro);
    return () => document.documentElement.classList.remove("l-locked");
  }, [intro]);

  useEffect(() => {
    const el = root.current!, scene = createScene(canvas.current!), calm = still();
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const title = $("h1"), score = $(".l-score b"), flag = $(".l-flag"), skip = $(".l-skip"), button = start.current!;
    const captions = [...el.querySelectorAll<HTMLElement>(".l-caption")].map((n) => ({ n, from: +n.dataset.from!, to: +n.dataset.to!, line: n.querySelector<HTMLElement>("h2 span")!, body: n.querySelector<HTMLElement>(".l-body")!, seen: 9 }));
    const letters = [...el.querySelectorAll<HTMLElement>(".l-letter")].map((n, i) => ({ n, depth: [1, -0.7, 0.8, -1, 0.6, -0.9, 0.7, -0.6, 1][i], x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0, cx: 0, cy: 0, char: n.textContent!, left: 0, top: 0, width: 0, height: 0 }));
    let h = 1, em = 100, v = scrollY / canvas.current!.clientHeight, before = 0, drawn = opened.current ? 1 : 0, lastReal = -1, orbit = 0, time = 0, font = "", dirty = true, id = 0;
    let mouse: Point | null = null;

    // Места букв без сдвигов, в координатах страницы
    function measure() {
      const style = getComputedStyle(title);
      h = canvas.current!.clientHeight; em = parseFloat(style.fontSize); font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      for (const l of letters) { const b = l.n.getBoundingClientRect(); Object.assign(l, { left: b.left, top: b.top + scrollY, width: b.width, height: b.height, cx: b.left + b.width / 2, cy: b.top + scrollY + b.height / 2 }); }
      scene.resize(letters.at(-1)!.top + letters.at(-1)!.height);
      dirty = true;
    }
    function moveLetters(dt: number) {
      const k = Math.min(dt * 60, 2);
      let energy = 0;
      for (const l of letters) {
        let tx = 0, ty = 0, tr = 0;
        if (mouse) {
          const dx = l.cx - mouse[0], dy = l.cy - scrollY - mouse[1], d = Math.hypot(dx, dy) || 1, push = clamp(1 - d / (em * 0.95)) ** 2;
          tx = (dx / d) * push * em * 0.11 + (mouse[0] / innerWidth - 0.5) * l.depth * em * 0.05;
          ty = (dy / d) * push * em * 0.11 + (mouse[1] / innerHeight - 0.5) * l.depth * em * 0.07;
          tr = (dx / d) * push * 5 + (mouse[0] / innerWidth - 0.5) * l.depth * 2;
        }
        const damp = 0.82 ** k;
        l.vx = (l.vx + (tx - l.x) * 0.07 * k) * damp; l.vy = (l.vy + (ty - l.y) * 0.07 * k) * damp; l.vr = (l.vr + (tr - l.r) * 0.07 * k) * damp;
        l.x += l.vx * k; l.y += l.vy * k; l.r += l.vr * k;
        energy += Math.abs(l.vx) + Math.abs(l.vy) + Math.abs(l.vr);
      }
      return energy > 0.02;
    }

    function tick(now: number) {
      id = requestAnimationFrame(tick);
      const dt = Math.min((now - before) / 1000, 0.05); before = now;
      const real = clamp(scrollY / h, 0, END);
      let goal = real;
      if (calm) goal = real > STILLS.at(-1)! + 0.3 ? END : STILLS.reduce((a, b) => (Math.abs(b - real) < Math.abs(a - real) ? b : a));
      const old = v;
      v = calm || Math.abs(goal - v) < 0.0005 ? goal : v + (goal - v) * (1 - Math.exp(-dt * 9));
      const wasDrawn = drawn;
      if (opened.current) drawn = calm ? 1 : Math.min(1, drawn + dt / 1.7);
      const moving = !calm && real < 1 && moveLetters(dt), circling = !calm && v > END - 0.05;
      if (circling) orbit += dt * (button.matches(":hover, :focus-visible") ? 620 : 190);
      // Город живёт сам по себе, герой танцует и дышит, пока он на экране
      const alive = !calm && (real < 1 || (v > hopRange(3)[1] - 0.2 && real < PIN_END + 1));
      if (!calm) time += dt;
      if (!alive && !dirty && old === v && lastReal === real && wasDrawn === drawn && !moving && !circling) return;
      dirty = false; lastReal = real;

      const b = button.getBoundingClientRect();
      scene.draw({ v, real: calm && real > 0.5 && real < 1 ? 1 : real, intro: ramp(drawn, 0, 1), letters: letters.map((l) => ({ char: l.char, x: l.left, y: l.top, width: l.width, height: l.height, dx: l.x, dy: l.y, turn: l.r })), font, em, mouse, button: b, orbit, t: time });
      el.style.setProperty("--fg", isDark(v) ? "#edf3f1" : "#10292e");
      el.style.setProperty("--bg", background(v));
      skip.classList.toggle("off", real > END - 0.6);
      for (const c of captions) {
        const at = visibility(v, c.from, c.to);
        if (at === c.seen) continue;
        c.seen = at;
        c.line.style.transform = `translateY(${-at * 112}%)`;
        c.body.style.opacity = String(1 - Math.min(1, Math.abs(at) * 1.6));
      }
      score.textContent = String(Math.round(SCORE * ramp(v, FOUND[0] + 0.2, FOUND[0] + 0.75)));
      score.parentElement!.classList.toggle("full", v > FOUND[0] + 0.7);
      const on = v > HUMAN[0] + 0.5;
      if (flag.classList.contains("on") !== on) { flag.classList.toggle("on", on); flag.lastElementChild!.textContent = on ? "Отмечено для проверки" : "Отметить для проверки"; }
    }

    const point = (ev: PointerEvent) => { mouse = [ev.clientX, ev.clientY]; dirty = true; };
    const away = (ev: PointerEvent) => { if (ev.type === "pointerout" ? !ev.relatedTarget : ev.pointerType !== "mouse") { mouse = null; dirty = true; } };
    addEventListener("pointermove", point); addEventListener("pointerdown", point);
    addEventListener("pointerup", away); addEventListener("pointercancel", away); addEventListener("pointerout", away);
    const size = new ResizeObserver(measure); size.observe(canvas.current!);
    document.fonts.ready.then(measure);
    measure(); id = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(id); size.disconnect();
      removeEventListener("pointermove", point); removeEventListener("pointerdown", point);
      removeEventListener("pointerup", away); removeEventListener("pointercancel", away); removeEventListener("pointerout", away);
    };
  }, []);

  /** Кнопка разрастается на весь экран и становится фоном следующего. */
  function begin() {
    if (leaving.current) return;
    if (still()) { onStart(); return; }
    leaving.current = true;
    const b = start.current!.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const cover = document.createElement("div");
    cover.className = "l-cover";
    root.current!.append(cover);
    const from = `inset(${b.top}px ${innerWidth - b.right}px ${innerHeight - b.bottom}px ${b.left}px round 10px)`;
    cover.animate([{ clipPath: from }, { clipPath: `inset(${y - r}px ${innerWidth - x - r}px ${innerHeight - y - r}px ${x - r}px round 10px)` }], { duration: 620, easing: "cubic-bezier(.7,0,.2,1)", fill: "forwards" }).finished.then(onStart, onStart);
  }

  let n = 0;
  return (
    <div className="landing" ref={root}>
      {intro && <Curtain onOpen={() => { opened.current = true; }} onGone={onIntroEnd} />}
      <canvas ref={canvas} aria-hidden="true" />
      <a className="l-skip" href="#start">Пропустить</a>
      <main>
        <section className="l-hero">
          <h1 aria-label="TRACE Lite">
            {["TRACE", "LITE"].map((word) => (
              <span className="l-word" key={word} aria-hidden="true">{[...word].map((ch) => <span className="l-letter" key={n++}>{ch}</span>)}</span>
            ))}
          </h1>
          <p>Показывает банковскому аналитику путь денег между счетами и объясняет, какие переводы стоит проверить.</p>
        </section>

        <section className="l-story" style={{ "--screens": HUMAN[1] } as CSSProperties} aria-label="Проблема и решение">
          <div className="l-pin">
            {HOPS.map((h, i) => <Caption key={h.id} range={i ? hopRange(i) : [0.95, hopRange(0)[1]]} title={<>{money(h.amount).slice(0, -1)}<small>₸</small></>}><p>{h.text}</p></Caption>)}
            <Caption range={FIELD} title="Кажется, след потерян">
              <p>Четыре перевода затерялись среди {OPERATIONS}&nbsp;операций. По одному в них не разглядеть схему.</p>
            </Caption>
            <Caption range={FOUND} title="TRACE видит весь путь" className="l-found">
              <p className="l-score"><b>{SCORE}</b> из 100<span>, высокий риск</span></p>
              <div className="l-why"><p>Почему такая оценка у второго перевода:</p><ul>{REASONS.map((r) => <li key={r}>{r}</li>)}</ul></div>
            </Caption>
            <Caption range={[HUMAN[0], 99]} title="Решает человек">
              <p>TRACE ничего не блокирует. Аналитик видит весь путь и причины и сам решает, что делать дальше.</p>
              <p className="l-flag"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5 8.5 15 16 5.5" pathLength={1} /></svg><span>Отметить для проверки</span></p>
            </Caption>
          </div>
        </section>

        <section className="l-try">
          <h2>Хотите попробовать?</h2>
          <button ref={start} className="l-start" onClick={begin}>Начать</button>
          <p>Есть демо-файл, можно загрузить и свой CSV. История и все данные вымышленные.</p>
          <Made />
        </section>
      </main>
    </div>
  );
}
