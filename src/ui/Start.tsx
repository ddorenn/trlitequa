import { useEffect, useRef, useState } from "react";
import { createStartScene } from "./landing/startScene";
import type { Point } from "./landing/story";
import { CSV_TYPES } from "./labels";
import { Made } from "./Made";

/** Первый рабочий экран: загрузка файла. */
export function Start({ onFile, onDemo, error }: { onFile: (f: File) => void; onDemo: () => void; error?: string }) {
  const [over, setOver] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null), hot = useRef(false);
  hot.current = over;

  useEffect(() => {
    const el = canvas.current!, scene = createStartScene(el), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let id = 0, before = performance.now(), time = 0, mouse: Point | null = null;
    const still = () => scene.draw(0, 0, null, false);
    const tick = (now: number) => {
      id = requestAnimationFrame(tick);
      const dt = Math.min((now - before) / 1000, 0.05); before = now; time += dt;
      scene.draw(time, Math.max(dt, 0.001), mouse, hot.current);
    };
    const move = (e: PointerEvent) => { const b = el.getBoundingClientRect(); mouse = [e.clientX - b.left, e.clientY - b.top]; };
    const leave = (e: PointerEvent) => { if (e.type === "pointerout" ? !e.relatedTarget : e.pointerType !== "mouse") mouse = null; };
    const size = new ResizeObserver(() => { scene.resize(); if (calm) still(); });
    scene.resize(); size.observe(el);
    if (calm) { still(); document.fonts.ready.then(still); } else id = requestAnimationFrame(tick);
    addEventListener("pointermove", move); addEventListener("pointerdown", move); addEventListener("pointerup", leave); addEventListener("pointerout", leave);
    return () => {
      cancelAnimationFrame(id); size.disconnect();
      removeEventListener("pointermove", move); removeEventListener("pointerdown", move); removeEventListener("pointerup", leave); removeEventListener("pointerout", leave);
    };
  }, []);

  return (
    <main className="start">
      <canvas ref={canvas} aria-hidden="true" />
      <a className="brand" href="#">TRACE Lite</a>
      <section className="start-text">
        <h1>Проследите, куда ушли деньги</h1>
        <p>Загрузите таблицу переводов. TRACE найдёт подозрительные операции, объяснит причины и покажет путь денег от счёта к счёту.</p>
        <label className={`drop ${over ? "over" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) onFile(f); }}>
          <input type="file" accept={CSV_TYPES} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
          <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 32V10M14 19l10-10 10 10M8 32v8h32v-8" /></svg>
          <span><b>Выберите CSV</b><span className="drag">или перетащите файл сюда</span></span>
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="demo" onClick={onDemo}>Открыть демо-файл на 1000 вымышленных операций</button>
        <p className="small">Файл обрабатывается в браузере и никуда не отправляется. Признаки одного счёта уходят в сервис ИИ, только если нажать «Объясни этот счёт».</p>
      </section>
      <Made />
    </main>
  );
}
