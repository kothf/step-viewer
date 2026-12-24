// Motion studies by hand, the rows motion.mjs leaves out (tests list /mnt/project-files/tests/mates-motion-tests.md):
// E3 linear motor, E5 explode / camera / appearance tracks, E7 several studies, F5 interference over a study,
// F6 recordings, F7 a motor driving a gear mate, F8 undo of study changes.
import { open, snap, idle, clickAt, check, finish } from "./lib.mjs";
import { plateAndPin, faceSpot, doc, CYL, TOP } from "./mates.mjs";

const { browser, pg } = await open("motion2");
const vp = await plateAndPin(pg);
const mo = () => pg.evaluate(() => { const m = window.__sv.motion; return { id: m.study.id, name: m.study.name, duration: m.study.duration, tracks: m.study.tracks.map(k => ({ kind: k.kind, motion: k.motion })), studies: (window.__sv.asm.doc.motions ?? []).map(s => s.name), time: m.time, clash: m.clash?.items?.length ?? null }; });
/** Shown part i as the view draws it: turn about Z (deg), position, visibility and opacity. */
const shown = i => pg.evaluate(i => {
  const p = window.__sv.viewer.parts[i], g = p.group; g.updateMatrixWorld(true);
  const e = g.matrixWorld.elements, m = p.mesh.material;
  return { ang: (Math.atan2(e[1], e[0]) * 180) / Math.PI, x: e[12], y: e[13], z: e[14], visible: p.mesh.visible && g.visible, opacity: m.transparent ? m.opacity : 1 };
}, i);
const cam = () => pg.evaluate(() => window.__sv.viewer.camera.position.toArray());
const field = async (sel, v) => { const i = pg.locator(sel); if (!(await i.count())) return false; await i.fill(String(v)); await i.press("Enter"); await pg.waitForTimeout(600); return true; };
const mo$ = a => pg.click(`#motion [data-mo="${a}"]`);
const end = async () => { await mo$("end"); await pg.waitForTimeout(2500); await idle(pg); };
const start = async () => { await mo$("start"); await pg.waitForTimeout(1500); await idle(pg); };
const wrap = d => (((d % 360) + 540) % 360) - 180;

// Concentric pin/hole and a 10 mm distance between the pin top and the plate top (as motion.mjs).
await pg.click('#asm-tools [data-ac="mate"]'); await pg.waitForTimeout(400);
await clickAt(pg, await faceSpot(pg, 1, CYL)); await pg.waitForTimeout(300);
await clickAt(pg, await faceSpot(pg, 0, CYL)); await pg.waitForTimeout(700);
await pg.keyboard.press("Enter"); await pg.waitForTimeout(1200); await idle(pg);
await clickAt(pg, await faceSpot(pg, 1, TOP)); await pg.waitForTimeout(300);
await clickAt(pg, await faceSpot(pg, 0, TOP)); await pg.waitForTimeout(700);
await pg.click('#asm-matebar [data-mbt="distance"]'); await pg.waitForTimeout(400);
{ const inp = pg.locator('#asm-matebar [data-mb="val"]'); await inp.click({ clickCount: 3 }); await pg.keyboard.type("10"); await pg.keyboard.press("Enter"); }
await pg.waitForTimeout(1200); await idle(pg);
await pg.click('#asm-pm [data-a="ok"]').catch(() => {}); await pg.waitForTimeout(500);
const d0 = await doc(pg);
const conc = d0.mates.find(m => m.type === "concentric")?.id, dist = d0.mates.find(m => m.type === "distance")?.id;
check("setup", !!conc && !!dist, "a pin with a concentric and a 10 mm distance mate", d0.mates);
const rest = await shown(1);

await pg.click('#asm-tools [data-ac="motion"]'); await pg.waitForTimeout(800);

// F8: a duration change is an undo step: Ctrl+Z puts it back, Ctrl+Y does it again.
{
  const before = (await mo()).duration;
  await field('#motion input[data-mo="duration"]', "2");
  const set = (await mo()).duration;
  await pg.mouse.click(vp[0], vp[1] + 220); await pg.waitForTimeout(300);
  await pg.keyboard.press("Control+z"); await pg.waitForTimeout(900);
  const undone = (await mo()).duration;
  await pg.keyboard.press("Control+y"); await pg.waitForTimeout(900);
  const redone = (await mo()).duration;
  check("F8", set === 2 && undone === before && redone === 2, "the study's duration (2 s) is one undo step: Ctrl+Z takes it back, Ctrl+Y does it again", { before, set, undone, redone }, await snap(pg, "undo"));
}

// E3: a linear motor on the distance mate at 8 mm/s: over 2 s the pin rises (or sinks) 16 mm along its axis without turning.
{
  await pg.selectOption('#motion select[data-mo="add"]', `motor:${dist}`); await pg.waitForTimeout(600);
  const kind = await pg.locator('#motion select[data-p="motion"]').inputValue().catch(() => null);
  const ok = await field('#motion input[data-p="speed"]', "8");
  await end();
  const at = await shown(1);
  check("E3", kind === "linear" && ok && Math.abs(Math.abs(at.z - rest.z) - 16) < 0.05 && Math.abs(wrap(at.ang - rest.ang)) < 0.5, "a linear motor at 8 mm/s on the distance mate: after 2 s the pin has moved 16 mm along its axis and not turned", { kind, rest: rest.z, z: at.z, turn: wrap(at.ang - rest.ang) }, await snap(pg, "linear-motor"));
}

// E7: rename, duplicate, delete, new and switch studies.
{
  await field('#motion input[data-mo="name"]', "Lift");
  const named = await mo();
  await mo$("dupstudy"); await pg.waitForTimeout(800);
  const dup = await mo();
  await mo$("delstudy"); await pg.waitForTimeout(800);
  const del = await mo();
  await mo$("new"); await pg.waitForTimeout(800);
  const fresh = await mo();
  const opts = await pg.$$eval('#motion select[data-mo="study"] option', os => os.map(o => ({ v: o.value, t: o.textContent })));
  const lift = opts.find(o => o.t === "Lift");
  if (lift) { await pg.selectOption('#motion select[data-mo="study"]', lift.v); await pg.waitForTimeout(800); }
  const back = await mo();
  check("E7", named.name === "Lift" && dup.studies.length === 2 && dup.name !== "Lift" && dup.tracks.length === 1 && del.studies.length === 1 && del.name === "Lift" && fresh.tracks.length === 0 && back.name === "Lift" && back.tracks.length === 1,
    "a study is renamed (Lift), duplicated with its track, the copy deleted, a new empty study made, and the list switches back to Lift", { named: named.name, dup, del: del.studies, fresh: fresh.tracks, opts, back: back.name }, await snap(pg, "studies"));
  // On in the new study.
  const other = opts.find(o => o.t !== "Lift");
  if (other) { await pg.selectOption('#motion select[data-mo="study"]', other.v); await pg.waitForTimeout(800); }
}

// E5: exploded view track (Auto explode, then Explode in the pane), camera (Rotate model) and an appearance fade.
{
  await pg.click('#asm-tools [data-ac="explode"]'); await pg.waitForTimeout(600);
  await pg.click('#asm-pm [data-a="auto"]'); await pg.waitForTimeout(1500); await idle(pg);
  await pg.click('#asm-pm [data-a="ok"]').catch(() => {}); await pg.waitForTimeout(800);
  if (!(await pg.isVisible("#motion"))) { await pg.click('#asm-tools [data-ac="motion"]'); await pg.waitForTimeout(800); }
  await start();
  const s0 = await shown(1), c0 = await cam();
  await mo$("wexplode"); await pg.waitForTimeout(700);
  await mo$("orbit"); await pg.waitForTimeout(700);
  const pin = d0.comps[1].id;
  await pg.selectOption('#motion select[data-mo="add"]', `look:${pin}`); await pg.waitForTimeout(600);
  const faded = await field('#motion input[data-p="v"]', "0");
  const tr = (await mo()).tracks.map(k => k.kind);
  // Half way: the camera has turned half round, the pin is on its way out and half faded.
  await end();
  const s1 = await shown(1), c1 = await cam();
  const moved = Math.hypot(s1.x - s0.x, s1.y - s0.y, s1.z - s0.z);
  const camMid = await pg.evaluate(() => { const m = window.__sv.motion; return m.study.tracks.find(k => k.kind === "camera")?.keys?.length ?? 0; });
  check("E5", tr.includes("explode") && tr.includes("camera") && tr.includes("look") && faded && moved > 5 && (!s1.visible || s1.opacity < 0.05) && camMid >= 3,
    "Explode animates the exploded view (the pin moves out), Rotate model adds camera keys round the model, and an appearance track fades the pin out by the end", { tr, moved, s1, camKeys: camMid, c0, c1 }, await snap(pg, "explode-camera-look"));
}

// F5 needs a free component: a second pin dropped beside the plate, moved into the plate by a placement track.
await mo$("close"); await pg.waitForTimeout(1000);
await pg.click('#asm-tools [data-ac="insert"]'); await pg.waitForTimeout(300);
await pg.locator("#asm-menu [data-doc]:not([aria-disabled])").first().click(); await pg.waitForTimeout(800);
await clickAt(pg, [vp[0] + 260, vp[1] + 140]); await pg.waitForTimeout(1500); await idle(pg);
await pg.mouse.move(vp[0], vp[1]); await pg.keyboard.press("f"); await pg.waitForTimeout(900);
const pin2 = (await doc(pg)).comps[2];
{
  await pg.click('#asm-tools [data-ac="motion"]'); await pg.waitForTimeout(800);
  await mo$("new"); await pg.waitForTimeout(800);
  await field('#motion input[data-mo="duration"]', "1");
  const s0 = await shown(2);
  await pg.selectOption('#motion select[data-mo="add"]', `pose:${pin2.id}`); await pg.waitForTimeout(600);
  // End key: the pin's origin moved to (−25, 0, −10), through the plate's solid left of the hole.
  const tf = pin2.tf, dx = -25 - tf[3], dy = -tf[7], dz = -10 - tf[11];
  const okx = await field('#motion input[data-p="dx"]', dx.toFixed(3));
  await field('#motion input[data-p="dy"]', dy.toFixed(3));
  await field('#motion input[data-p="dz"]', dz.toFixed(3));
  await end();
  const at = await shown(2);
  await mo$("clash");
  await pg.waitForFunction(() => window.__sv.motion.clash, null, { timeout: 120000 }).catch(() => {});
  await idle(pg);
  const c = await mo();
  check("F5", okx && Math.abs(at.x - s0.x - dx) < 0.05 && Math.abs(at.y - s0.y - dy) < 0.05 && c.clash >= 1, "a placement track moves the free pin into the plate; Interference lists the clash over the study", { at, clash: c.clash, rest: [pin2.tf[3], pin2.tf[7], pin2.tf[11]], want: [dx, dy, dz], keys: await pg.evaluate(() => window.__sv.motion.study.tracks.find(k => k.kind === "pose")?.keys) }, await snap(pg, "interference"));
  await pg.click('#motion [data-mo="clashclose"]').catch(() => {});
}

// F6: Video (WebM), GIF and PNG frames each download a file.
{
  await pg.selectOption('#motion select[data-mo="fps"]', "15").catch(() => {});
  const grab = async (a, ms = 120000) => {
    const dl = pg.waitForEvent("download", { timeout: ms }).catch(() => null);
    await mo$(a);
    const d = await dl;
    return d ? d.suggestedFilename() : null;
  };
  const webm = await grab("webm");
  await pg.waitForTimeout(800);
  const gif = await grab("gif");
  await pg.waitForTimeout(800);
  const png = await grab("png");
  check("F6", !!webm && /\.webm$/i.test(webm) && !!gif && /\.gif$/i.test(gif) && !!png && /\.zip$/i.test(png), "Video, GIF and image frames each record the study and download a file", { webm, gif, png }, await snap(pg, "recordings"));
}

// F7: a rotary motor on the first pin's concentric mate drives the second pin through a 1:1 gear mate.
{
  await mo$("close"); await pg.waitForTimeout(1000);
  // Pin 2 concentric with the plate's origin Z axis, then a gear between the pins.
  await pg.click('#asm-tools [data-ac="mate"]'); await pg.waitForTimeout(400);
  await clickAt(pg, await faceSpot(pg, 2, CYL)); await pg.waitForTimeout(300);
  await clickAt(pg, await faceSpot(pg, 0, TOP)); await pg.waitForTimeout(500);
  await pg.click('#asm-pm [data-morg="Z"]'); await pg.waitForTimeout(500);
  await pg.click('#asm-pm [data-mt="concentric"]').catch(() => {}); await pg.waitForTimeout(400);
  await pg.click('#asm-pm [data-a="ok"]'); await pg.waitForTimeout(1200); await idle(pg);
  await clickAt(pg, await faceSpot(pg, 1, CYL)); await pg.waitForTimeout(300);
  await clickAt(pg, await faceSpot(pg, 2, CYL)); await pg.waitForTimeout(600);
  await pg.click('#asm-pm [data-mt="gear"]'); await pg.waitForTimeout(400);
  await field("#asm-pm [data-ratio]", "1");
  await pg.click('#asm-pm [data-a="ok"]'); await pg.waitForTimeout(1200); await idle(pg);
  await pg.click('#asm-pm [data-a="ok"]').catch(() => {}); await pg.waitForTimeout(500);
  const gear = (await doc(pg)).mates.find(m => m.type === "gear");
  const r1 = await shown(1), r2 = await shown(2);
  await pg.click('#asm-tools [data-ac="motion"]'); await pg.waitForTimeout(800);
  await mo$("new"); await pg.waitForTimeout(800);
  await field('#motion input[data-mo="duration"]', "1.25");
  await pg.selectOption('#motion select[data-mo="add"]', `motor:${conc}`); await pg.waitForTimeout(600);
  await field('#motion input[data-p="speed"]', "60");
  await end();
  const a1 = await shown(1), a2 = await shown(2);
  const t1 = wrap(a1.ang - r1.ang), t2 = wrap(a2.ang - r2.ang);
  check("F7", !!gear && Math.abs(Math.abs(t1) - 90) < 2 && Math.abs(t1 + t2) < 2, "a 60 rpm motor on the first pin turns it 450° in 1.25 s and the 1:1 gear turns the second pin as far the other way", { gear: !!gear, t1, t2 }, await snap(pg, "gear-motor"));
}

await finish(browser, pg);
