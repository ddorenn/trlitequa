export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  // iPhone сначала спрашивает разрешение, поэтому ссылка должна прожить подольше
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
