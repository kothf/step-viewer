// AI4 drawing assistant planner (docs/FRS-ai.md AT-AI4-1..3): the pure parts, no page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { clashes, overallSize, sectionPlans, titleFill, today, type AxisView } from "../../src/drawing/assist";
import { viewAxes, type MHole } from "../../src/kernel/drawing";
import { projectedDir } from "../../src/drawing/views";

// The AT-AI4-1 plate: 120 × 80 × 20, two Ø10 through holes at (±35, 0) along Z.
const hole = (x: number): MHole => ({ o: [x, 0, 0], ax: [0, 0, 1], segs: [{ k: "cyl", v0: 0, v1: 20, r0: 5, r1: 5 }], open: [true, true] });
const holes = [hole(-35), hole(35)];
// Front, top and right views as model-axis views.
const front = viewAxes({ dir: [0, -1, 0], up: [0, 0, 1] });
const top = viewAxes({ dir: [0, 0, 1], up: [0, 1, 0] });
const right = viewAxes({ dir: [1, 0, 0], up: [0, 0, 1] });
const views: AxisView[] = [
  { name: "Front", ...front, area: 120 * 20 },
  { name: "Top", ...top, area: 120 * 80 },
  { name: "Right", ...right, area: 80 * 20 },
];

test("AT-AI4-1: the section cuts the top view through both bores, at y = 0", () => {
  const p = sectionPlans(holes, views);
  assert.ok(p.length > 0);
  const best = p[0];
  assert.equal(best.view, "Top");
  assert.equal(best.holes, 2);
  assert.equal(best.endOn, true);
  assert.equal(best.dir, "h");
  assert.deepEqual(best.normal.map(Math.abs), [0, 1, 0]);
  assert.ok(Math.abs(best.c) < 0.01);
  // The side view's vertical cut holds both bores too, but sees them from the side: second. (The front view's vertical
  // cuts hold one bore each.)
  assert.equal(p[1].view, "Right");
  assert.equal(p[1].holes, 2);
  assert.equal(p[1].endOn, false);
});

test("sections: a tilted bore and an iso view give none", () => {
  const k = 1 / Math.sqrt(3), tilted: MHole = { o: [0, 0, 0], ax: [k, k, k], segs: [], open: [true, true] };
  assert.equal(sectionPlans([tilted], views).length, 0);
  const iso = viewAxes({ dir: [1, -1, 1], up: [0, 0, 1] });
  assert.equal(sectionPlans(holes, [{ name: "Iso", ...iso, area: 1 }]).length, 0);
  assert.equal(sectionPlans([], views).length, 0);
});

test("AT-AI4-3: overall size, date and title fields", () => {
  assert.equal(overallSize([[-60, -40, 0], [60, 40, 20]]), "120 × 80 × 20");
  assert.equal(overallSize([[0, 0, 0], [10.256, 3.5, 1]], ","), "10,26 × 3,5 × 1");
  assert.equal(today(new Date(2026, 11, 3)), "2026-12-03");
  // A typed author and date are kept; Company comes from Settings.
  assert.deepEqual(titleFill({ author: "A. Test", date: "2025-01-01" }, { author: "Me", company: "Shop" }, "2026-12-13"), { company: "Shop" });
  assert.deepEqual(titleFill({}, {}, "2026-12-13"), { date: "2026-12-13" });
  assert.deepEqual(titleFill({ date: " " }, { author: " " }, "2026-12-13"), { date: "2026-12-13" });
});

test("AT-AI4-2: clashes between views, texts, frame and title block", () => {
  const frame: [number, number, number, number] = [10, 10, 410, 287], title: [number, number, number, number] = [230, 10, 410, 66];
  const v = [{ id: "a", box: [20, 100, 120, 200] as [number, number, number, number] }, { id: "b", box: [121, 100, 200, 200] as [number, number, number, number] }];
  // 1 mm apart: too close for views.
  assert.deepEqual(clashes(v, [], frame, title).map(c => c.kind), ["views"]);
  v[1].box = [125, 100, 200, 200];
  assert.equal(clashes(v, [], frame, title).length, 0);
  // A text inside its own view is fine, inside another it is not; two texts on each other clash; one on the title block too.
  const texts = [
    { id: "t1", view: "a", box: [50, 150, 60, 154] as [number, number, number, number] },
    { id: "t2", view: "a", box: [150, 150, 160, 154] as [number, number, number, number] },
    { id: "t3", view: "b", box: [155, 152, 165, 156] as [number, number, number, number] },
    { id: "t4", box: [300, 40, 320, 44] as [number, number, number, number] },
  ];
  const kinds = clashes(v, texts, frame, title).map(c => `${c.kind}:${c.a}${c.b ? ">" + c.b : ""}`).sort();
  assert.deepEqual(kinds, ["textview:t2>b", "texts:t2>t3", "texttitle:t4"].sort());
  // Off the frame.
  assert.deepEqual(clashes([{ id: "c", box: [0, 100, 50, 150] }], [], frame, title).map(c => c.kind), ["frame"]);
  // A detail view drawn over its parent is not a clash.
  assert.equal(clashes([...v, { id: "d", box: [30, 110, 60, 140], detail: true }], [], frame, title).length, 0);
});

test("views: projected directions keep model axes (planner input)", () => {
  // The planner needs the view axes the sheet gives; a projected view of the front, first angle, is a model axis view.
  const d = projectedDir({ dir: [0, -1, 0], up: [0, 0, 1] }, [0, -1], "first");
  const a = viewAxes(d);
  assert.equal(a.x.filter(c => Math.abs(c) > 0.999).length, 1);
  assert.equal(a.y.filter(c => Math.abs(c) > 0.999).length, 1);
});
