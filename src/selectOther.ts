// Select other (FR-SEL-004): the list of every face and edge under a point of the view, front to back, those hidden
// behind the model included. The row under the pointer (or with the keyboard focus) lights up through the model; a
// click on it picks that face or edge exactly as a click on it in the view would, in whatever command is open.
import * as THREE from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { t } from "./i18n";
import { MI } from "./menuIcons";
import { fmtLen } from "./tools/units";

/** One face or edge under the pointer. */
export interface OtherPick {
  kind: "face" | "edge";
  /** What it is, with its size: "Cylindrical face · R 5 mm". */
  label: string;
  /** What it belongs to: the feature, the component or the part; "" = nothing worth saying. */
  owner: string;
  /** Distance from the eye, for the order of the list. */
  dist: number;
  /** The face's triangles, or the edge as pairs of points, in world coordinates. */
  shape: () => Float32Array;
}

/** A face in words with the size that tells it from its neighbours. */
export function faceLabel(f: { type: string; radius?: number; cone?: unknown }): string {
  const kind = f.type === "plane" ? t("Planar face") : f.type === "cylinder" ? t("Cylindrical face") : f.type === "sphere" ? t("Spherical face") : f.cone ? t("Conical face") : t("Face");
  return (f.type === "cylinder" || f.type === "sphere") && f.radius != null ? `${kind} · R ${fmtLen(f.radius)}` : kind;
}

/** An edge in words with its size: the radius of a round one, the length of a straight one. */
export function edgeLabel(e: { type: string; radius?: number; start: readonly number[]; end: readonly number[] }): string {
  if ((e.type === "circle" || e.type === "arc") && e.radius != null) return `${e.type === "circle" ? t("Circular edge") : t("Arc edge")} · R ${fmtLen(e.radius)}`;
  if (e.type === "line") return `${t("Line edge")} · ${fmtLen(Math.hypot(e.end[0] - e.start[0], e.end[1] - e.start[1], e.end[2] - e.start[2]))}`;
  return t("Edge");
}

/** A polyline as pairs of points, each turned into world coordinates by `M` when given. */
export function edgePairs(pts: ArrayLike<number>, M?: THREE.Matrix4): Float32Array {
  const n = Math.max(0, Math.floor(pts.length / 3) - 1), out = new Float32Array(n * 6), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) {
    v.set(pts[(i + k) * 3], pts[(i + k) * 3 + 1], pts[(i + k) * 3 + 2]);
    if (M) v.applyMatrix4(M);
    v.toArray(out, i * 6 + k * 3);
  }
  return out;
}

/** The triangles `start` to `start + count` of a shown mesh, in world coordinates. */
export function faceTris(mesh: THREE.Mesh, start: number, count: number): Float32Array {
  const pos = mesh.geometry.getAttribute("position"), idx = mesh.geometry.getIndex(), out = new Float32Array(count * 9), v = new THREE.Vector3();
  mesh.updateWorldMatrix(true, false);
  for (let i = 0; i < count * 3; i++) v.fromBufferAttribute(pos, idx ? idx.getX(start * 3 + i) : start * 3 + i).applyMatrix4(mesh.matrixWorld).toArray(out, i * 3);
  return out;
}

/** Which kinds a command takes. */
export type OtherKinds = "face" | "edge" | "both";

/** The rows in the order of the list: faces front to back, then edges front to back. */
export function orderPicks<T extends { kind: "face" | "edge"; dist: number }>(picks: T[], kinds: OtherKinds = "both", most = 40): T[] {
  const of = (k: "face" | "edge") => (kinds === "both" || kinds === k ? picks.filter(p => p.kind === k).sort((a, b) => a.dist - b.dist).slice(0, most) : []);
  return [...of("face"), ...of("edge")];
}

/** The row to start on: the first face behind the front one, since the front one is what a plain click takes. */
export function firstRow(picks: { kind: "face" | "edge" }[]): number {
  return picks.filter(p => p.kind === "face").length > 1 ? 1 : 0;
}

/** Shortest distance on screen from (x, y) to a polyline, and the share along the nearest piece (`seg` = its index); points behind the eye are null. */
export function polyDistance(pts: ([number, number] | null)[], x: number, y: number): { px: number; seg: number; u: number } {
  let best = { px: Infinity, seg: 0, u: 0 };
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k];
    if (!a || !b) continue;
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const u = l2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0;
    const px = Math.hypot(a[0] + dx * u - x, a[1] + dy * u - y);
    if (px < best.px) best = { px, seg: k - 1, u };
  }
  return best;
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** A face or edge drawn through the model, in the colour of the app's hover highlight. */
export function litShape(p: OtherPick, size: THREE.Vector2): THREE.Object3D {
  const color = 0x3d8bfd;
  let o: THREE.Mesh | LineSegments2;
  if (p.kind === "face") {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p.shape(), 3));
    o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  } else {
    const m = new LineMaterial({ color, linewidth: 5, depthTest: false, transparent: true });
    m.resolution.copy(size);
    o = new LineSegments2(new LineSegmentsGeometry().setPositions(p.shape()), m);
  }
  o.renderOrder = 3200;
  o.raycast = () => {};
  o.userData.selectOther = p.kind;
  return o;
}

let shut: (() => void) | null = null;
/** Closes the list without a pick. */
export function closeOtherList() { shut?.(); }
export const otherListOpen = () => !!shut;

/**
 * Shows the list beside (x, y). `lit` gets the row to light up (null = none), `pick` the one chosen, `back` the focus
 * when the list closes without a choice.
 */
export function openOtherList(picks: OtherPick[], x: number, y: number, on: { lit(p: OtherPick | null): void; pick(p: OtherPick, e: MouseEvent): void; back(): void }) {
  closeOtherList();
  const m = document.createElement("div");
  m.id = "sel-other";
  m.className = "mc-menu sel-other";
  m.setAttribute("role", "menu");
  m.setAttribute("aria-label", t("Select other"));
  const both = new Set(picks.map(p => p.kind)).size > 1;
  let last = "";
  // One owner for every row says nothing; the front face is told from the ones behind it, which often read the same.
  const owners = new Set(picks.map(p => p.owner)).size > 1, front = picks.filter(p => p.kind === "face").length > 1;
  const note = (p: OtherPick, i: number) => [owners && p.owner ? `<span translate="no">${esc(p.owner)}</span>` : "", front && !i ? esc(t("in front")) : ""].filter(Boolean).join(" · ");
  m.innerHTML = picks.map((p, i) => {
    const head = both && p.kind !== last ? `<div class="mc-menu-h" role="presentation">${esc(p.kind === "face" ? t("Faces") : t("Edges"))}</div>` : "";
    last = p.kind;
    return `${head}<button type="button" role="menuitem" tabindex="-1" data-i="${i}"><span class="mc-i" aria-hidden="true">${p.kind === "face" ? MI.face : MI.edge}</span>${esc(p.label)}`
      + `${note(p, i) ? `<small>${note(p, i)}</small>` : ""}</button>`;
  }).join("");
  document.body.appendChild(m);
  // Beside the pointer, not over it: what lights up is under the pointer.
  const r = m.getBoundingClientRect(), gap = 28;
  m.style.left = `${Math.max(4, x + gap + r.width > innerWidth - 4 ? x - gap - r.width : x + gap)}px`;
  m.style.top = `${Math.max(4, Math.min(y - 20, innerHeight - r.height - 4))}px`;
  const btns = [...m.querySelectorAll<HTMLButtonElement>("button")];
  const close = () => {
    if (shut !== close) return;
    shut = null;
    m.remove();
    document.removeEventListener("pointerdown", outside, true);
    window.removeEventListener("resize", close);
    window.removeEventListener("wheel", wheel, true);
    on.lit(null);
  };
  const outside = (e: PointerEvent) => { if (!m.contains(e.target as Node)) close(); };
  // Zooming moves the model away from under the list.
  const wheel = (e: WheelEvent) => { if (!m.contains(e.target as Node)) close(); };
  shut = close;
  document.addEventListener("pointerdown", outside, true);
  window.addEventListener("resize", close);
  window.addEventListener("wheel", wheel, true);
  btns.forEach((b, i) => {
    // Only a pointer that moves chooses: the list often opens under one resting on the menu row that opened it.
    b.addEventListener("pointermove", e => { if ((e.movementX || e.movementY) && document.activeElement !== b) b.focus(); });
    b.addEventListener("focus", () => on.lit(picks[i]));
    b.addEventListener("click", e => { close(); on.pick(picks[i], e); });
  });
  m.addEventListener("contextmenu", e => e.preventDefault());
  m.addEventListener("keydown", e => {
    const k = btns.indexOf(document.activeElement as HTMLButtonElement), n = btns.length;
    const to = e.key === "ArrowDown" ? (k + 1) % n : e.key === "ArrowUp" ? (k - 1 + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
    if (to >= 0) { e.preventDefault(); btns[to].focus(); }
    else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); close(); on.back(); }
    // Enter and Space press the row; no key goes on to the command behind the list.
    e.stopPropagation();
  });
  btns[firstRow(picks)].focus();
}
