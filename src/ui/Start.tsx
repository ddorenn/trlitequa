import { useState } from "react";

/** Первый экран: загрузка файла. */
export function Start({ onFile, onDemo, error }: { onFile: (f: File) => void; onDemo: () => void; error?: string }) {
  const [over, setOver] = useState(false);
  return (
    <main className="start">
      <section className="start-text">
        <a className="brand" href="#">TRACE Lite</a>
        <h1>Проследите, куда ушли деньги</h1>
        <p>Загрузите таблицу переводов. TRACE найдёт подозрительные операции, объяснит причины и покажет путь денег от счёта к счёту.</p>
        <label className={`drop ${over ? "over" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) onFile(f); }}>
          <input type="file" accept=".csv,text/csv" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
          <b>Выберите CSV</b><span>или перетащите файл сюда</span>
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="link" onClick={onDemo}>Открыть демо-файл на 1000 вымышленных операций</button>
        <p className="small">Файл обрабатывается в браузере и никуда не отправляется.</p>
      </section>
      <svg className="start-art" viewBox="0 0 640 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <g className="calm"><path d="M-20 120H180L300 240H660M-20 610H240L340 510H660M90-20V260L200 370V740M560-20V150L460 250V740" /></g>
        <path className="trail" pathLength={1} d="M-20 360H110L230 240H330L430 340V440L520 530H660" />
        {[[110, 360], [230, 240], [330, 240], [430, 340], [430, 440], [520, 530]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="15" />)}
        {[["752 000 ₸", 140, 402], ["709 600 ₸", 236, 212], ["691 800 ₸", 456, 346], ["679 500 ₸", 392, 580]].map(([t, x, y]) => <text key={t} x={x} y={y}>{t}</text>)}
      </svg>
    </main>
  );
}
