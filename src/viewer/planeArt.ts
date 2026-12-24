// How a reference plane looks in the view, the same in parts and assemblies: a tinted square with a border and its name
// in the corner, and an arrow along its normal to drag. Sizes on screen stay the same at any zoom.
import * as THREE from "three";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import type { PlanePlace } from "../refPlane";
import type { Viewer } from "./Viewer";

export const PLANE_COLORS = { XY: 0x2f6fed, XZ: 0x2f9e44, YZ: 0xe8590c, other: 0x7c8594, on: 0xf08c00 } as const;

const LABEL_PX = 13;
const css = (c: number) => `#${c.toString(16).padStart(6, "0")}`;

/** The plane's name at a point: a sprite kept the same size on screen. */
function nameSprite(v: Viewer, text: string, color: number, at: THREE.Vector3, order: number): THREE.Sprite {
  const cv = document.createElement("canvas"), g = cv.getContext("2d")!, k = 3, font = `600 ${LABEL_PX * k}px system-ui, sans-serif`;
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 8 * k, h = (LABEL_PX + 6) * k;
  cv.width = w; cv.height = h;
  g.font = font;
  g.textBaseline = "middle";
  // An outline in the page's colour keeps it readable over the model.
  g.lineJoin = "round"; g.lineWidth = 4 * k;
  g.strokeStyle = document.documentElement.dataset.theme === "dark" ? "rgb(20 22 26 / 0.9)" : "rgb(255 255 255 / 0.9)";
  g.strokeText(text, 4 * k, h / 2);
  g.fillStyle = css(color);
  g.fillText(text, 4 * k, h / 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.position.copy(at);
  s.center.set(0, 1);
  s.renderOrder = order;
  s.userData.planeName = text;
  s.onBeforeRender = () => { const px = v.pxWorld(s.position); s.scale.set((w / k) * px, (h / k) * px, 1); s.updateMatrixWorld(true); };
  return s;
}

export interface PlaneLook {
  /** The square's middle and half sides. */
  centre: THREE.Vector3; half: [number, number];
  color: number; opacity: number; width?: number;
  name?: string;
  /** Put on the pick mesh's `userData.plane`. */
  key?: string;
  /** Hidden by the model in front of it (a plane that only stands there); else drawn through it. */
  depth?: boolean;
}

/** One plane as a group: the fill (its `userData.plane` = `key`), the border and the name. */
export function planeArt(v: Viewer, f: PlanePlace, o: PlaneLook): THREE.Group {
  const out = new THREE.Group(), x = new THREE.Vector3(...f.x), y = new THREE.Vector3(...f.y);
  const at = (u: number, w: number) => o.centre.clone().addScaledVector(x, u * o.half[0]).addScaledVector(y, w * o.half[1]);
  const p = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
  const fill = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(p).setIndex([0, 1, 2, 0, 2, 3]),
    new THREE.MeshBasicMaterial({ color: o.color, transparent: true, opacity: o.opacity, side: THREE.DoubleSide, depthWrite: false }));
  fill.userData.plane = o.key;
  fill.renderOrder = 2400;
  const pos: number[] = [];
  for (let i = 0; i < 4; i++) pos.push(...p[i].toArray(), ...p[(i + 1) % 4].toArray());
  const mat = new LineMaterial({ color: o.color, linewidth: o.width ?? 1.2, worldUnits: false, depthTest: !!o.depth, transparent: true });
  mat.resolution.set(v.size.x, v.size.y);
  const border = new LineSegments2(new LineSegmentsGeometry().setPositions(pos), mat);
  border.onBeforeRender = () => mat.resolution.set(v.size.x, v.size.y);
  border.renderOrder = 2500;
  out.add(fill, border);
  if (o.name) out.add(nameSprite(v, o.name, o.color, p[3], 2510));
  return out;
}

/** The drag arrow along a plane's normal, at `at`; `userData.pick` is what a pointer ray is tested against. */
export function arrowArt(v: Viewer, at: THREE.Vector3, dir: THREE.Vector3): THREE.Group {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: PLANE_COLORS.on, depthTest: false, transparent: true });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 10).translate(0, 0.5, 0), mat);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 18).translate(0, 1.25, 0), mat);
  const pick = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.7, 8).translate(0, 0.85, 0), new THREE.MeshBasicMaterial({ visible: false }));
  g.add(shaft, head, pick);
  g.position.copy(at);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  shaft.renderOrder = head.renderOrder = 2600;
  g.userData.pick = pick;
  const size = () => { g.scale.setScalar(v.pxWorld(g.position) * 34); g.updateMatrixWorld(true); };
  size();
  shaft.onBeforeRender = size;
  return g;
}

/** Frees what a group of plane art holds. */
export function disposeArt(g: THREE.Object3D) {
  g.traverse(o => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose?.();
    const mt = m.material as (THREE.Material & { map?: THREE.Texture | null }) | undefined;
    mt?.map?.dispose();
    mt?.dispose?.();
  });
}

/** The plane whose corners can be dragged now: the selected one. */
export interface SizedPlane { id: string; frame: PlanePlace; centre: THREE.Vector3; half: number }

/** The four corner dots of a selected plane, drawn over the model. */
export function cornerArt(p: SizedPlane): THREE.Points {
  const g = new THREE.BufferGeometry().setFromPoints(cornersOf(p));
  const o = new THREE.Points(g, new THREE.PointsMaterial({ color: PLANE_COLORS.on, size: 9, sizeAttenuation: false, depthTest: false, transparent: true }));
  o.renderOrder = 2610;
  return o;
}
function cornersOf(p: SizedPlane): THREE.Vector3[] {
  const x = new THREE.Vector3(...p.frame.x), y = new THREE.Vector3(...p.frame.y);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) => p.centre.clone().addScaledVector(x, u * p.half).addScaledVector(y, w * p.half));
}

/**
 * Dragging a selected plane's corner resizes it, as in other CAD apps. `get` = the plane that can be resized now, `show`
 * draws it at another size while dragging, `done` keeps the size (absent when the drag was given up with Esc).
 */
export function bindPlaneResize(v: Viewer, get: () => SizedPlane | null, show: (id: string, half: number | null) => void, done: (id: string, half: number) => void) {
  const canvas = v.renderer.domElement;
  let drag: { p: SizedPlane; half: number } | null = null;
  const px = (q: THREE.Vector3) => { const r = canvas.getBoundingClientRect(), s = q.clone().project(v.camera); return [r.left + ((s.x + 1) / 2) * r.width, r.top + ((1 - s.y) / 2) * r.height]; };
  const onCorner = (e: PointerEvent, p: SizedPlane) => cornersOf(p).some(c => { const s = px(c); return Math.hypot(s[0] - e.clientX, s[1] - e.clientY) <= 8; });
  window.addEventListener("pointerdown", e => {
    if (e.button !== 0 || e.target !== canvas) return;
    const p = get();
    if (!p || !onCorner(e, p)) return;
    e.stopImmediatePropagation(); e.preventDefault();
    v.controls.enabled = false;
    drag = { p, half: p.half };
  }, true);
  window.addEventListener("pointermove", e => {
    if (!drag) return;
    e.stopImmediatePropagation();
    const r = canvas.getBoundingClientRect(), rc = new THREE.Raycaster(), { p } = drag;
    rc.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), v.camera);
    const n = new THREE.Vector3(...p.frame.n), hit = rc.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, p.centre), new THREE.Vector3());
    if (!hit) return;
    hit.sub(p.centre);
    const half = Math.max(Math.abs(hit.dot(new THREE.Vector3(...p.frame.x))), Math.abs(hit.dot(new THREE.Vector3(...p.frame.y))), v.pxWorld(p.centre) * 12);
    drag.half = Math.round(half * 100) / 100;
    show(p.id, drag.half);
  }, true);
  const end = (keep: boolean) => { const d = drag; drag = null; v.controls.enabled = true; if (!d) return; show(d.p.id, null); if (keep && d.half !== d.p.half) done(d.p.id, d.half); };
  window.addEventListener("pointerup", e => { if (drag) { e.stopImmediatePropagation(); end(true); } }, true);
  window.addEventListener("keydown", e => { if (drag && e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); end(false); } }, true);
}
