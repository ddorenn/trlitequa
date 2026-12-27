export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  // iPhone сначала спрашивает разрешение, поэтому ссылка должна прожить подольше
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Отметки хранятся только в этом браузере, отдельно для каждого файла. */
export function loadFlags(file: string): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(`trace:${file}`) ?? "[]")); } catch { return new Set(); }
}
export function saveFlags(file: string, flags: Set<string>) {
  try { localStorage.setItem(`trace:${file}`, JSON.stringify([...flags])); } catch { /* хранилище может быть закрыто */ }
}
