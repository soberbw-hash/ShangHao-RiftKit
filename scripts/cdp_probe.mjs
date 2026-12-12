// 通过 WebView2 远程调试端口检查页面状态与运行时错误。
// 用法：node scripts/cdp_probe.mjs [port]

const port = process.argv[2] ?? "9222";

const list = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json());
const page = list.find((p) => p.type === "page");
if (!page) {
  console.error("没有可调试页面");
  process.exit(1);
}
console.log("page:", page.id, "url:", page.url || "(空)", "title:", page.title || "(空)");

const ws = new WebSocket(page.webSocketDebuggerUrl);
let seq = 0;
const pending = new Map();

function send(method, params = {}) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve) => pending.set(id, resolve));
}

ws.addEventListener("message", (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
    return;
  }
  if (msg.method === "Runtime.consoleAPICalled") {
    const text = (msg.params.args ?? [])
      .map((a) => a.value ?? a.description ?? a.type)
      .join(" ");
    console.log(`[console.${msg.params.type}]`, text);
  }
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    console.log("[exception]", d.exception?.description ?? d.text);
  }
  if (msg.method === "Log.entryAdded") {
    console.log(`[log.${msg.params.entry.level}]`, msg.params.entry.text);
  }
});

ws.addEventListener("error", (e) => console.error("ws error", e.message ?? e));

await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve, { once: true });
  ws.addEventListener("error", reject, { once: true });
});

await send("Runtime.enable");
await send("Log.enable");

const res = await send("Runtime.evaluate", {
  expression: `JSON.stringify({
    href: location.href,
    ready: document.readyState,
    title: document.title,
    rootLen: document.getElementById('root')?.innerHTML?.length ?? -1,
    bodyLen: document.body?.innerHTML?.length ?? -1,
    scripts: [...document.scripts].map(s => s.src).filter(Boolean),
    css: [...document.styleSheets].map(s => s.href).filter(Boolean)
  })`,
  returnByValue: true,
});
console.log("state:", res.result?.result?.value ?? JSON.stringify(res));

// 等一会儿收集异步错误
await new Promise((r) => setTimeout(r, 2500));
ws.close();
process.exit(0);
