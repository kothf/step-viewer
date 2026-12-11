// Double Commander viewer plugin (native/dc-wlx): files saved by the app by hand (a part, an assembly made from it,
// a drawing of two sheets) are drawn by the plugin's own code (`mcad-render`, built by `make` in native/dc-wlx).
// DC-1 part picture, DC-2 assembly picture, DC-3 drawing sheets, DC-4 files from older versions say what to do,
// DC-5 STEP through the reader (MCAD_READER = mobiuscad-import, else skipped), DC-6 STL, DC-7 STEP without the reader.
// Needs the packaged app served on HT_URL and python3 with Pillow (pixel counts).
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { open, idle, check, makeBlock, saveModel, finish, OUT } from "./lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const RENDER = join(here, "../../native/dc-wlx/mcad-render");
if (!existsSync(RENDER)) throw new Error("build native/dc-wlx first (make)");
const dir = join(OUT, "dcwlx");
mkdirSync(dir, { recursive: true });

/** Draws `file` to a PNG; returns the tool's output, its exit code and how much of the picture is not background. */
function render(file, png, ...args) {
  const env = typeof args[args.length - 1] === "object" ? args.pop() : process.env;
  const r = spawnSync(RENDER, [file, png, "640", "480", ...args], { encoding: "utf8", env });
  let ink = 0;
  if (!r.status) ink = Number(execFileSync("python3", ["-c", `
from PIL import Image
im = Image.open(${JSON.stringify(png)}).convert("RGB")
bg = im.getpixel((2, im.height // 2))
b = im.tobytes()
n = len(b) // 3
print(sum(1 for i in range(n) if abs(b[3*i] - bg[0]) + abs(b[3*i+1] - bg[1]) + abs(b[3*i+2] - bg[2]) > 60) / n)`], { encoding: "utf8" }));
  return { out: (r.stdout + r.stderr).trim(), status: r.status, ink };
}

const { browser, pg } = await open("dcwlx");
await makeBlock(pg, 100, 60, 20);
const part = await saveModel(pg, dir, "Block");
let r = render(part, join(dir, "part.png"));
check("DC-1", r.status === 0 && /part, 12 triangles/.test(r.out) && r.ink > 0.05, "a part saved by the app is drawn shaded with its edges", r, join(dir, "part.png"));

// assembly from the part (File ▸ Make assembly from part)
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="asm-part"]');
await idle(pg);
await pg.waitForFunction(() => window.__sv.asm.doc?.components?.length > 0, null, { timeout: 60000 });
await idle(pg);
const asm = await saveModel(pg, dir, "Block assembly");
r = render(asm, join(dir, "asm.png"));
check("DC-2", r.status === 0 && /assembly, 12 triangles/.test(r.out) && r.ink > 0.05, "an assembly saved by the app is drawn from its parts' meshes and placements", r, join(dir, "asm.png"));

// drawing of the part: 3 views on sheet 1, a second sheet with 3 views too
const [fc] = await Promise.all([pg.waitForEvent("filechooser"), (async () => { await pg.click("#file-btn"); await pg.click('#file-menu [data-f="open"]'); })()]);
await fc.setFiles([part]);
await idle(pg);
await pg.click("#new-more"); await pg.click("#new-drawing");
await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 });
const std3 = async () => {
  const tab = await pg.evaluate(() => document.querySelector('#drw .drw-cmds [data-a="std3"]')?.closest("[data-cpane]")?.dataset.cpane ?? null);
  if (tab) await pg.click(`#drw [data-ctab="${tab}"]`);
  await pg.click('#drw .drw-cmds [data-a="std3"]');
  await pg.waitForFunction(() => window.__sv.drw.ready() && window.__sv.drw.doc().sheets.some(s => s.views.length), null, { timeout: 120000 });
};
await std3();
await pg.click('#drw [data-a="addsheet"]');
await pg.waitForTimeout(500);
await std3();
const drw = await saveModel(pg, dir, "Block drawing");
const r1 = render(drw, join(dir, "sheet1.png"), "--sheet", "1"), r2 = render(drw, join(dir, "sheet2.png"), "--sheet", "2");
check("DC-3", r1.status === 0 && r2.status === 0 && /sheet 1 of 2/.test(r1.out) && /sheet 2 of 2/.test(r2.out) && r1.ink > 0.01 && r2.ink > 0.01,
  "both sheets of a drawing are drawn with their views and title block", { r1, r2 }, join(dir, "sheet1.png"));

// DC-4: a file with neither picture says so in words
const old = process.env.DC_OLD;
if (old) {
  r = render(old, join(dir, "old.png"));
  check("DC-4", r.status === 1 && /save it again/.test(r.out), "a file saved before the pictures were kept asks to be saved again", r);
}
// DC-5..7: other CAD files
const step = join(here, "../../src/worker/warmup.step");
if (process.env.MCAD_READER) {
  r = render(step, join(dir, "step.png"));
  check("DC-5", r.status === 0 && /^STEP, \d+ triangles/.test(r.out) && r.ink > 0.05, "a STEP file is read by the bundled reader and drawn shaded", r, join(dir, "step.png"));
}
r = render(join(here, "../fixtures/dcwlx/block.stl"), join(dir, "stl.png"));
check("DC-6", r.status === 0 && /STL, 16 triangles/.test(r.out) && r.ink > 0.05, "an STL file is drawn shaded with its sharp edges", r, join(dir, "stl.png"));
r = render(step, join(dir, "noreader.png"), { ...process.env, MCAD_READER: "/nonexistent/mobiuscad-import" });
check("DC-7", r.status === 1 && /need the model reader/.test(r.out), "without the reader a STEP file says what is missing", r);
await finish(browser, pg);
