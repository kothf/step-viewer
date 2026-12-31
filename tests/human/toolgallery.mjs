// A sheet of pictures of toolbox parts, each opened in the app and shown large, with its name and sizes under it.
// node bench/run.mjs tests/fixtures/toolbox-parts.ts <folder> Tubes && node tests/human/toolgallery.mjs <folder> <out.png>
// VIEW=bottom adds each part from below (pins and holes). COLS, CAPTIONS (JSON file: kind → [title, line]).
import { readFileSync } from "node:fs";
import { open, openFiles, launch } from "./lib.mjs";
const [dir, out] = process.argv.slice(2), list = JSON.parse(readFileSync(`${dir}/list.json`)), cap = process.env.CAPTIONS ? JSON.parse(readFileSync(process.env.CAPTIONS)) : {};
if (process.env.PART) { const [i, n] = process.env.PART.split("/").map(Number), k = Math.ceil(list.length / n); list.splice(0, (i - 1) * k); list.splice(k); }
const COLS = +(process.env.COLS ?? 6), views = process.env.VIEW === "bottom" ? ["iso", "below"] : ["iso"];
// PART=1/4 takes the first quarter of the list; ALL=1 names each picture by its size.
const { browser, pg } = await open("gallery", "&nospare");
const cells = [];
for (const p of list) {
  await openFiles(pg, [`${dir}/${p.file ?? p.kind}.mcadprt`]);
  await pg.waitForFunction(k => window.__sv.viewer.parts.length && !window.__sv.modeller?.busy, p.kind, { timeout: 60000 }).catch(() => {});
  const pics = [];
  for (const v of views) {
    pics.push(await pg.evaluate(v => {
      const w = window.__sv.viewer, V = w.camera.position.constructor;
      const bar = document.querySelector("#mc-layer"); if (bar) bar.style.visibility = "hidden";
      w.viewFrom(new V(...(v === "iso" ? [0.55, -1, 0.55] : [0.55, -1, -0.8])).normalize(), false);
      w.render();
      const c = w.renderer.domElement, s = document.createElement("canvas"), k = Math.min(c.width, c.height);
      s.width = s.height = 420;
      s.getContext("2d").drawImage(c, (c.width - k) / 2, (c.height - k) / 2, k, k, 0, 0, 420, 420);
      return s.toDataURL("image/png");
    }, v));
  }
  // parts that go in from behind the panel are built with their front down
  if (p.flip) pics.reverse();
  cells.push({ ...p, pics });
  console.log(p.kind);
}
await browser.close();
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const html = `<style>body{margin:0;padding:16px;font:15px/1.3 Inter,system-ui,sans-serif;background:#fff;width:${COLS * (views.length * 210 + 14)}px}main{display:grid;grid-template-columns:repeat(${COLS},1fr);gap:14px}
figure{margin:0;border:1px solid #d5dbe3;border-radius:8px;overflow:hidden}figure div{display:flex}img{width:${100 / views.length}%;display:block}figcaption{padding:8px 10px}b{display:block}small{color:#546070;font-size:12.5px}</style><main>`
  + cells.map(c => { const [t, l] = cap[c.kind] ?? [process.env.ALL ? c.size : c.label, Object.entries(c.x ?? {}).map(([k, v]) => `${k} ${v}`).join(", ")]; return `<figure><div>${c.pics.map(p => `<img src="${p}">`).join("")}</div><figcaption><b>${esc(t)}</b><small>${esc(l)}</small></figcaption></figure>`; }).join("") + "</main>";
const b2 = await launch(), q = await b2.newPage({ viewport: { width: COLS * (views.length * 210 + 14) + 32, height: 800 }, deviceScaleFactor: 2 });
await q.setContent(html);
await q.waitForTimeout(400);
await q.screenshot({ path: out, fullPage: true });
await b2.close();
