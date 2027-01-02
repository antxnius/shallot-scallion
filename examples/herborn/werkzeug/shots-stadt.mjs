// node shots-stadt.mjs FILE NAME=ex,ey,ez/tx,ty,tz [NAME=...] [size=1600x950] [light=evening] -> HERBORN_BILDER/NAME.png
// All pictures come from the program itself (hidden window). Waits until every model and surface is there.
import { spawn } from "node:child_process"; import { mkdirSync, rmdirSync, writeFileSync, existsSync, readFileSync, rmSync, statSync, utimesSync } from "node:fs";
import { statfsSync } from "node:fs"; // Windows makes its page file bigger while a large place is open; drive C: must not run full.
for (let i = 0; ; i++) { const q = statfsSync("C:/"), mb = (q.bavail * q.bsize) / 1e6; if (mb > 700) break; if (i === 0) console.log("drive C: has only", Math.round(mb), "MB, waiting"); if (i > 30) { console.log("no free place on drive C:"); process.exit(1); } await new Promise((r) => setTimeout(r, 4000)); }
const S = process.env.HERBORN_ARBEIT, OUT = process.env.HERBORN_BILDER ?? `${S}/bilder`, PORT = process.env.HERBORN_PORT ?? 5393; mkdirSync(OUT, { recursive: true }); const [file, ...rest] = process.argv.slice(2); const opt = Object.fromEntries(rest.map((a) => [a.slice(0, a.indexOf("=")), a.slice(a.indexOf("=") + 1)]));
const [w, h] = (opt.size ?? "1600x950").split("x").map(Number); delete opt.size; const light = opt.light; delete opt.light; const js = opt.run; delete opt.run; const before = {}; for (const k of Object.keys(opt)) if (k.startsWith("run.")) { before[k.slice(4)] = opt[k]; delete opt[k]; } const alone = opt.alone || file === "stadt" || file === "markt" || file === "herborn"; delete opt.alone; const views = Object.entries(opt); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// A place whose owner was stopped is free again after 100 seconds.
const stale = () => { for (const s of [0, 1]) try { if (Date.now() - statSync(`${S}/edge-lock-${s}`).mtimeMs > 100000) rmdirSync(`${S}/edge-lock-${s}`); } catch {} };
let n = -1; for (let i = 0; i < 120 && n < 0; i++) { stale(); for (const s of [0]) try { mkdirSync(`${S}/edge-lock-${s}`); n = s; break; } catch {} if (n < 0) await wait(700); } if (n < 0) { console.log("no free place, try again"); process.exit(1); }
let other = false; if (alone) { for (let i = 0; i < 60 && !other; i++) { try { mkdirSync(`${S}/edge-lock-${1 - n}`); other = true; } catch { await wait(500); } } }
const dir = `${OUT}/.fenster`; mkdirSync(dir, { recursive: true }); rmSync(`${dir}/DevToolsActivePort`, { force: true });
// Drive C: is nearly full: what this window has stored goes before each run, and it loads nothing extra.
for (const q of ["ProvenanceData", "Crashpad", "Default/Cache", "Default/Code Cache"]) try { rmSync(`${dir}/${q}`, { recursive: true, force: true }); } catch {}
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", ["--headless=new", "--no-first-run", "--disable-component-update", "--disk-cache-size=20000000", `--user-data-dir=${dir}`, "--remote-debugging-port=0", `--window-size=${w},${h}`, "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const end = (code) => { try { edge.kill(); } catch {} try { rmdirSync(`${S}/edge-lock-${n}`); } catch {} if (other) try { rmdirSync(`${S}/edge-lock-${1 - n}`); } catch {} process.exit(code); }; const late = setTimeout(() => { console.log("took too long"); end(1); }, 300000);
setInterval(() => { for (const k of [0, 1]) try { utimesSync(`${S}/edge-lock-${k}`, new Date(), new Date()); } catch {} }, 15000).unref(); for (const s of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(s, () => end(1));
try {
  for (let i = 0; i < 100 && !existsSync(`${dir}/DevToolsActivePort`); i++) await wait(100); await wait(150); const port = readFileSync(`${dir}/DevToolsActivePort`, "utf8").split("\n")[0];
  let page; for (let i = 0; i < 40 && !page; i++) { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"); if (!page) await wait(100); }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r)); let id = 0; const open = new Map(); const seen = new Set();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { open.get(m.id)?.(m.result ?? m); open.delete(m.id); } else if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) { const t = m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300); if (!seen.has(t)) console.log(m.params.type, t); seen.add(t); } else if (m.method === "Runtime.exceptionThrown") console.log("THROWN", JSON.stringify(m.params.exceptionDetails.exception?.description ?? "").slice(0, 400)); };
  const send = (method, params = {}) => new Promise((r) => { open.set(++id, r); ws.send(JSON.stringify({ id, method, params })); }); const run = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.value;
  await send("Runtime.enable"); await send("Page.enable"); await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  const v = (t) => t.replace("/", "&to="); await send("Page.navigate", { url: `http://127.0.0.1:${PORT}/?file=/hb/${file}.scallion&bare&eye=${v(views[0][1])}` });
  let ok = false; for (let i = 0; i < 600 && !ok; i++) { ok = await run(`!!(window.scallion && scallion.view && scallion.view.ready && scallion.view.ready())`); if (!ok) await wait(100); } if (!ok) console.log("not ready, picture anyway");
  if (!(await run(`scallion.view.project?.items.length`)) || (await run(`fetch("/hb/${file}.scallion").then((r) => r.json()).then((d) => d.structures.length, () => -1)`)) !== (await run(`scallion.view.project.items.length`))) console.log("!! REFUSED: the program does not show this file but an older one");
  if (light) await run(`scallion.view.setLight(${JSON.stringify(light)})`);
  if (js) console.log("run:", await run(js));
  for (const [name, at] of views) {
    if (before[name]) await run(before[name]);
    const [eye, to] = at.split("/").map((p) => p.split(",").map(Number)); await run(`(async () => { const v = scallion.view; v.free = ${JSON.stringify([eye, to])}; v.placeCamera(); v.redraw(true); for (let i = 0; i < 8; i++) await new Promise((r) => requestAnimationFrame(r)); })()`); await wait(350);
    const shot = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${name}.png`, Buffer.from(shot.data, "base64")); console.log("ok", `${OUT}/${name}.png`);
  }
  if (await run(`scallion.view.renderer.getContext().isContextLost()`)) console.log("!! GRAPHICS LOST, pictures are empty: take them again");
  console.log("draw calls / triangles:", await run(`JSON.stringify(scallion.view.cost ? scallion.view.cost() : "")`)); clearTimeout(late); end(0);
} catch (e) { console.log("failed", e.message); end(1); }
