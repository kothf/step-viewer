// Draws the file type icons of the desktop app as SVG and PNG into src-tauri/mime/icons/. Run
// `node scripts/file-icons.mjs` after changing the design and commit the result. The app's own part,
// assembly and drawing share one bracket: alone, with a pin and a plate, and as drawing views.
// The exchange formats carry their name on a band, and the picture says what is inside. Up to
// 32 px a simpler picture is used, since thin lines blur there.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const OUT = path.join(import.meta.dirname, "..", "src-tauri", "mime", "icons");
export const KINDS = [
  "part", "assembly", "drawing", "results", "plugin", "block", // the app's own
  "step", "stl", "iges", "brep", "obj", "3mf", "gltf", "sldprt", "sldasm", "gerber", "drill", "dxf", "dwg", "vtu",
];
export const SIZES = [16, 22, 24, 32, 48, 64, 128, 256];
const SMALL = 32;

const CYAN = { top: "#9beaf6", left: "#38bdd3", right: "#1a8aa3", line: "#0b3b4d" };
const AMBER = { top: "#ffdc94", left: "#f5a838", right: "#c97a14", line: "#5a3305" };
const STEEL = { top: "#dfe8f1", left: "#a3b3c4", right: "#728499", line: "#2a3848" };

const GREEN = { top: "#b9f0b4", left: "#4fbf67", right: "#23874a", line: "#0b3b22" };
const GOLD = { top: "#fff0a6", left: "#e6c02f", right: "#a98412", line: "#443404" };
const BLUE = { top: "#a9c8ff", left: "#4c84ec", right: "#2a55b5", line: "#dfeaff" };
const VIOLET = { dark: [92, 52, 158], light: [233, 214, 255], line: "#2c1457" };

const n = (v) => String(Math.round(v * 100) / 100);
const pts = (list) => list.map(([x, y]) => `${n(x)},${n(y)}`).join(" ");

/** Isometric projector: x runs right and down, y left and down, z up. */
const iso = (cx, cy, s) => (x, y, z) => [cx + (x - y) * 0.866 * s, cy + ((x + y) * 0.5 - z) * s];
const circle = (P, x, y, z, r, a0 = 0, a1 = 360) => {
  const out = [];
  for (let a = a0; a <= a1; a += 7.5) out.push(P(x + r * Math.cos((a * Math.PI) / 180), y + r * Math.sin((a * Math.PI) / 180), z));
  return out;
};
const face = (list, fill, line, w) => `<polygon points="${pts(list)}" fill="${fill}"${w ? ` stroke="${line}" stroke-width="${n(w)}" stroke-linejoin="round"` : ""}/>`;

function box(P, [x0, y0, z0], [x1, y1, z1], c, w) {
  return [
    face([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], c.left, c.line, w),
    face([P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)], c.right, c.line, w),
    face([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], c.top, c.line, w),
  ].join("");
}

/** The bracket: an L seen from its side, W long, D deep, H high, T thick. */
const W = 4, D = 3.4, H = 3.9, T = 1.15, HX = 2.6, HY = D / 2, HR = 0.86;
function bracket(P, c, w, hole) {
  return [
    face([P(T, 0, T), P(T, D, T), P(T, D, H), P(T, 0, H)], c.right, c.line, w),
    face([P(T, 0, T), P(W, 0, T), P(W, D, T), P(T, D, T)], c.top, c.line, w),
    hole ? face(circle(P, HX, HY, T, HR), c.line, c.line, 0) : "",
    face([P(W, 0, 0), P(W, D, 0), P(W, D, T), P(W, 0, T)], c.right, c.line, w),
    face([P(0, 0, H), P(T, 0, H), P(T, D, H), P(0, D, H)], c.top, c.line, w),
    face([P(0, D, 0), P(W, D, 0), P(W, D, T), P(T, D, T), P(T, D, H), P(0, D, H)], c.left, c.line, w),
  ].join("");
}
function pin(P, z0, z1, r, c, w) {
  // The outline's ends in this projection are at -45° and 135°.
  const body = [...circle(P, HX, HY, z0, r, -45, 135), ...circle(P, HX, HY, z1, r, -45, 135).reverse()];
  return face(body, `url(#pin)`, c.line, w) + face(circle(P, HX, HY, z1, r), c.top, c.line, w);
}

const PIN = `<linearGradient id="pin"><stop offset="0" stop-color="${AMBER.left}"/><stop offset=".35" stop-color="${AMBER.top}"/><stop offset="1" stop-color="${AMBER.right}"/></linearGradient>`;

/** The page every icon sits on: dark for models, paper for a drawing. */
function page(small, paper) {
  const [x0, y0, x1, y1, f, r, w] = small ? [22, 4, 234, 252, 60, 18, 12] : [36, 10, 220, 246, 50, 14, 5];
  const edge = paper ? "#5b7690" : "#7f9bb5";
  const d = `M${x0 + r} ${y0}H${x1 - f}L${x1} ${y0 + f}V${y1 - r}Q${x1} ${y1} ${x1 - r} ${y1}H${x0 + r}Q${x0} ${y1} ${x0} ${y1 - r}V${y0 + r}Q${x0} ${y0} ${x0 + r} ${y0}Z`;
  const fold = `M${x1 - f} ${y0}V${y0 + f - r}Q${x1 - f} ${y0 + f} ${x1 - f + r} ${y0 + f}H${x1}Z`;
  return {
    defs: `<linearGradient id="page" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${paper ? "#ffffff" : "#22384f"}"/><stop offset="1" stop-color="${paper ? "#e3ecf4" : "#0f1c2b"}"/></linearGradient>`,
    svg: `<path d="${d}" fill="url(#page)" stroke="${edge}" stroke-width="${w}" stroke-linejoin="round"/><path d="${fold}" fill="${paper ? "#b9cbdc" : "#9db6cc"}" stroke="${edge}" stroke-width="${small ? 0 : w}" stroke-linejoin="round"/>`,
  };
}

function drawingViews(small) {
  const ink = "#17324a", dim = "#0f8aa6";
  if (small) {
    return `<path d="M62 84H104V160H190V206H62Z" fill="#a9e6f2" stroke="${ink}" stroke-width="16" stroke-linejoin="round"/>`;
  }
  const s = `fill="#cfeef5" stroke="${ink}" stroke-width="6" stroke-linejoin="round"`;
  const l = `fill="none" stroke="${dim}" stroke-width="3.5" stroke-linecap="round"`;
  const c = `fill="none" stroke="${dim}" stroke-width="3" stroke-dasharray="11 4 3 4"`;
  return [
    `<path d="M58 62H79V113H130V134H58Z" ${s}/>`, // front
    `<path d="M150 74H198V134H150ZM150 113H198" ${s}/>`, // side
    `<path d="M58 168H130V216H58ZM79 168V216" ${s}/>`, // top
    `<circle cx="104" cy="192" r="12" fill="#fff" stroke="${ink}" stroke-width="6"/>`,
    `<path d="M104 160V224M84 192H140" ${c}/>`,
    `<path d="M58 141V157M130 141V157M60 151H128M66 147L60 151L66 155M122 147L128 151L122 155" ${l}/>`, // length
    `<path d="M150 192H198M150 207H198M150 222H198" ${l} style="stroke:#7f9bb5"/>`, // title block
  ].join("");
}

/** A solid with steps going up to the back: the shape says the format's name. */
function stairs(P, c, w, count) {
  const run = 4.2 / count, rise = 3.9 / count, depth = 3.4;
  const out = [];
  for (let i = 0; i < count; i++) {
    const x = i * run, top = (count - i) * rise;
    out.push(face([P(x, 0, top), P(x + run, 0, top), P(x + run, depth, top), P(x, depth, top)], c.top, c.line, w));
    out.push(face([P(x + run, 0, top - rise), P(x + run, depth, top - rise), P(x + run, depth, top), P(x + run, 0, top)], c.right, c.line, w));
  }
  const side = [P(0, depth, 0), P(4.2, depth, 0)];
  for (let i = count - 1; i >= 0; i--) side.push(P((i + 1) * run, depth, (count - i) * rise), P(i * run, depth, (count - i) * rise));
  out.push(face(side, c.left, c.line, w));
  return out.join("");
}

/** A ball of 20 flat triangles, each shaded by the way it faces. */
function facets(cx, cy, r, c, w) {
  const g = (1 + Math.sqrt(5)) / 2, k = 1 / Math.hypot(1, g), v = [];
  for (const a of [-1, 1]) for (const b of [-g, g]) v.push([0, a, b], [a, b, 0], [b, 0, a]);
  const turn = ([x, y, z]) => {
    const a = 0.42, b = 0.3;
    const x1 = x * Math.cos(a) + z * Math.sin(a), z1 = z * Math.cos(a) - x * Math.sin(a);
    return [x1 * k, (y * Math.cos(b) - z1 * Math.sin(b)) * k, (z1 * Math.cos(b) + y * Math.sin(b)) * k];
  };
  const q = v.map(turn), side = 2 * k + 1e-6, out = [];
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < side;
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let m = j + 1; m < 12; m++) {
    const t = [q[i], q[j], q[m]];
    if (!near(t[0], t[1]) || !near(t[1], t[2]) || !near(t[0], t[2])) continue;
    const mid = [0, 1, 2].map((e) => (t[0][e] + t[1][e] + t[2][e]) / 3), len = Math.hypot(...mid);
    if (mid[2] <= 0) continue;
    const lit = Math.min(1, Math.max(0, (mid[0] * -0.5 + mid[1] * 0.7 + mid[2] * 0.5) / len));
    const col = c.dark.map((d, e) => Math.round(d + (c.light[e] - d) * lit));
    out.push(face(t.map(([x, y]) => [cx + x * r, cy - y * r]), `rgb(${col})`, w ? c.line : `rgb(${col})`, w || 1));
  }
  return out.join("");
}

/** Pictures of the other formats, drawn about 0,0 within a radius of 62. */
const grid = (f, a, b) => Array.from({ length: a + 1 }, (_, i) => Array.from({ length: b + 1 }, (_, j) => f(i / a, j / b)));
const line = (list, stroke, w, more = "") => `<polyline points="${pts(list)}" fill="none" stroke="${stroke}" stroke-width="${n(w)}" stroke-linejoin="round" stroke-linecap="round"${more}/>`;
const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * Math.min(1, Math.max(0, t))))})`;
const HEAT = [[49, 92, 214], [40, 190, 205], [90, 205, 90], [250, 205, 60], [226, 62, 46]];
const heat = (t) => { const x = Math.min(3.999, Math.max(0, t * 4)), i = Math.floor(x); return mix(HEAT[i], HEAT[i + 1], x - i); };

/** IGES: a curved surface with its lines. */
function surface(small) {
  const f = (u, v) => [(u - v) * 58, (u + v - 1) * 40 - Math.sin(u * 5.6) * 15];
  const k = small ? 2 : 4, g = grid(f, 24, k), out = [];
  for (let i = 0; i < 24; i++) {
    const c = mix([232, 104, 34], [255, 222, 170], 0.5 + 0.5 * Math.cos((i / 24) * 5.6 + 0.4));
    out.push(face([g[i][0], g[i + 1][0], g[i + 1][k], g[i][k]], c, c, 1.5));
  }
  const ink = "#5a2205", w = small ? 0 : 3;
  if (w) {
    for (let j = 1; j < k; j++) out.push(line(g.map((r) => r[j]), ink, 2));
    for (let i = 6; i < 24; i += 6) out.push(line(g[i], ink, 2));
    out.push(line([...g[0], ...g.map((r) => r[k]), ...[...g[24]].reverse(), ...g.map((r) => r[0]).reverse()], ink, w));
  }
  return out.join("");
}
/** BREP: a cube whose edges and corners are marked. */
function edges(small) {
  const P = iso(0, 0, small ? 38 : 34), a = 0.85, c = { ...BLUE };
  const v = [[a, -a, a], [a, a, a], [-a, a, a], [-a, -a, a], [a, a, -a], [a, -a, -a], [-a, a, -a]].map((q) => P(...q));
  return box(P, [-a, -a, -a], [a, a, a], c, small ? 7 : 4) + (small ? "" : v.map(([x, y]) => `<circle cx="${n(x)}" cy="${n(y)}" r="7" fill="#ffd35c" stroke="#17243d" stroke-width="2.5"/>`).join(""));
}
/** OBJ: a vase of square facets. */
function vase(small) {
  const prof = small ? [[24, 54], [46, 18], [44, -8], [16, -34], [28, -56]] : [[25, 56], [42, 34], [47, 10], [36, -14], [18, -34], [28, -56]];
  const m = small ? 3 : 5, out = [], at = (r, y, k) => { const a = (k / m) * Math.PI; return [-Math.cos(a) * r, y + Math.sin(a) * r * 0.24]; };
  for (let i = 0; i + 1 < prof.length; i++) for (let k = 0; k < m; k++) {
    const [r0, y0] = prof[i], [r1, y1] = prof[i + 1], c = mix([255, 190, 214], [150, 28, 88], (k + 0.4) / m + (i % 2 ? 0.08 : -0.04));
    out.push(face([at(r0, y0, k), at(r0, y0, k + 1), at(r1, y1, k + 1), at(r1, y1, k)], c, small ? c : "#4a0a2a", small ? 1 : 2.5));
  }
  out.push(`<ellipse cx="0" cy="-56" rx="28" ry="7" fill="#6b1540" stroke="#4a0a2a" stroke-width="${small ? 0 : 2.5}"/>`);
  return out.join("");
}
/** 3MF: a body printed in layers. */
function layers(small) {
  const c = { top: "#ffc1b3", left: "#f0634a", right: "#b83420", line: "#4d1006" }, k = small ? 3 : 6, h = 92 / k, out = [];
  for (let i = 0; i < k; i++) {
    const r = 56 - (i / (k - 1)) * 24, y = 40 - i * h, t = h * (small ? 0.72 : 0.8), q = r * 0.42;
    out.push(`<path d="M${n(-r)} ${n(y - t)}V${n(y)}A${n(r)} ${n(q)} 0 0 0 ${n(r)} ${n(y)}V${n(y - t)}Z" fill="${i % 2 ? c.left : c.right}" stroke="${c.line}" stroke-width="${small ? 0 : 2.5}"/><ellipse cx="0" cy="${n(y - t)}" rx="${n(r)}" ry="${n(q)}" fill="${c.top}" stroke="${c.line}" stroke-width="${small ? 0 : 2.5}"/>`);
  }
  return `<g transform="translate(0 ${small ? 6 : -4})">${out.join("")}</g>`;
}
const BALL = `<radialGradient id="ball" cx=".36" cy=".3" r=".78"><stop offset="0" stop-color="#f4ffe0"/><stop offset=".25" stop-color="#c3ee4e"/><stop offset=".75" stop-color="#5f9a12"/><stop offset="1" stop-color="#2c5206"/></radialGradient>`;
/** glTF: a smooth lit ball with its shadow. */
const ball = (small) => `<ellipse cx="8" cy="54" rx="50" ry="9" fill="#000" opacity="${small ? 0 : 0.35}"/><circle cx="0" cy="-4" r="54" fill="url(#ball)"/>`;
/** Gerber: pads and tracks on a board. */
function tracks(small) {
  const cu = "#f2b544", w = small ? 15 : 8;
  const pad = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${cu}"/><circle cx="${x}" cy="${y}" r="${n(r * 0.42)}" fill="#0a2b1c"/>`;
  const run = (d) => `<path d="${d}" fill="none" stroke="${cu}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const board = `<rect x="-60" y="-56" width="120" height="112" rx="9" fill="#12784d" stroke="#8fe0b8" stroke-width="${small ? 0 : 3}"/>`;
  if (small) return board + run("M-32 30V-4L-4 -30H32") + run("M4 30H32") + pad(-32, 30, 18) + pad(32, -30, 18) + `<circle cx="24" cy="30" r="17" fill="${cu}"/>`;
  return board + run("M-40 34V4L-6 -32H38") + run("M-14 34V14L4 -4H38") + run("M12 34H38V22") + pad(-40, 34, 12) + pad(-14, 34, 12) + pad(12, 34, 12) + pad(38, -32, 12) + pad(38, -4, 12)
    + [0, 1, 2].map((i) => `<rect x="${-50 + i * 13}" y="-46" width="8" height="17" rx="2" fill="${cu}"/>`).join("");
}
/** Drill file: a twist drill over the holes of a board. */
function drill(small) {
  const w = small ? 0 : 3, r = small ? 21 : 14, x0 = small ? 0 : 6;
  const holes = small ? "" : [[-40, 34], [-14, 34], [44, 34]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="9" ry="6" fill="#07150f" stroke="#f2b544" stroke-width="4"/>`).join("");
  const y0 = -60, y1 = small ? 26 : 20, tip = small ? 48 : 36;
  const flutes = (small ? [-44, -8] : [-46, -26, -6]).map((y) => `<path d="M${x0 - r} ${y + 20}L${x0 + r} ${y}V${y + (small ? 13 : 9)}L${x0 - r} ${y + (small ? 33 : 29)}Z" fill="#54677c"/>`).join("");
  return `<path d="M-62 24H62V${small ? 58 : 50}H-62Z" fill="#12784d" stroke="#8fe0b8" stroke-width="${w}" stroke-linejoin="round"/>${holes}`
    + `<path d="M${x0 - r} ${y0}H${x0 + r}V${y1}L${x0} ${tip}L${x0 - r} ${y1}Z" fill="#dfe8f1" stroke="#2a3848" stroke-width="${w}" stroke-linejoin="round"/>${flutes}`;
}
/** DXF and DWG: lines on paper, a plate and a gear-like flange. */
function lines2d(kind, small) {
  const ink = kind === "dxf" ? "#1d5fae" : "#b3261e", w = small ? 16 : 6, a = `fill="none" stroke="${ink}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
  const c = `fill="none" stroke="#7f9bb5" stroke-width="3" stroke-dasharray="11 4 3 4"`;
  if (kind === "dxf") return small
    ? `<path d="M-46 44V-44H6A44 44 0 0 1 6 44Z" ${a}/>`
    : `<path d="M-56 44V-40H10A42 42 0 0 1 10 44Z" ${a}/><circle cx="10" cy="2" r="17" ${a}/><path d="M-32 -16V20" ${a}/><path d="M-66 2H64M10 -52V56" ${c}/>`;
  return small
    ? `<circle r="46" ${a}/><circle r="14" fill="${ink}"/>`
    : `<circle r="48" ${a}/><circle r="17" ${a}/>${[0, 90, 180, 270].map((t) => `<circle cx="32" transform="rotate(${t + 45})" r="6" fill="${ink}"/>`).join("")}<path d="M-62 0H62M0 -60V60" ${c}/>`;
}
/** VTU: a mesh coloured by temperature. */
function heatMesh(small) {
  const k = small ? 2 : 4, f = (u, v) => [(u - 0.5) * 116 + (v - 0.5) * 10, (v - 0.5) * 108], g = grid(f, k, k), out = [];
  for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) for (const t of [[[i, j], [i + 1, j], [i, j + 1]], [[i + 1, j], [i + 1, j + 1], [i, j + 1]]]) {
    const u = t.reduce((s, q) => s + q[0], 0) / 3 / k, v = t.reduce((s, q) => s + q[1], 0) / 3 / k, c = heat(1.08 - Math.hypot(u - 0.68, v - 0.3) * 1.25);
    out.push(face(t.map(([a, b]) => g[a][b]), c, small ? c : "#101c2b", small ? 1 : 2.5));
  }
  return out.join("");
}
/** A plugin of the app: a puzzle piece. */
const puzzle = (small) => `<path d="M-52 -28H-22C-30 -42 -22 -60 -4 -60S22 -42 14 -28H44V2C58 -6 74 2 74 20S58 46 44 38V68H-52V38C-38 46 -24 36 -24 20S-38 -6 -52 2Z" fill="${CYAN.left}" stroke="${small ? CYAN.left : CYAN.top}" stroke-width="${small ? 2 : 5}" stroke-linejoin="round"/>`;
/** A sketch block: curves tied together in a frame with handles. */
function block(small) {
  const c = CYAN.top, w = small ? 15 : 7;
  const h = [[-64, -64], [64, -64], [64, 64], [-64, 64]].map(([x, y]) => `<rect x="${x - (small ? 13 : 9)}" y="${y - (small ? 13 : 9)}" width="${small ? 26 : 18}" height="${small ? 26 : 18}" fill="${AMBER.left}"/>`).join("");
  return (small ? "" : `<rect x="-64" y="-64" width="128" height="128" fill="none" stroke="#7f9bb5" stroke-width="3.5" stroke-dasharray="10 7"/>`)
    + `<circle r="${small ? 34 : 36}" fill="none" stroke="${c}" stroke-width="${w}"/>${small ? "" : `<path d="M-36 0H36M0 -36V36" stroke="${c}" stroke-width="${w}"/>`}${h}`;
}

/** The exchange formats: name on the band, its colour, picture, paper page. */
const FORMATS = {
  iges: ["IGES", "#b4501a", surface], brep: ["BREP", "#2a58bb", edges], obj: ["OBJ", "#a52763", vase], "3mf": ["3MF", "#b83420", layers],
  gltf: ["GLTF", "#527f12", ball], gerber: ["GERBER", "#126b45", tracks], drill: ["DRILL", "#50637a", drill],
  dxf: ["DXF", "#1d5fae", (s) => lines2d("dxf", s), true], dwg: ["DWG", "#b3261e", (s) => lines2d("dwg", s), true], vtu: ["VTU", "#0f7484", heatMesh],
};

/** Letters as strokes on a 20 x 30 cell, so the picture needs no font. */
const LETTERS = {
  S: "M19 5Q16 1 10 1Q2 1 2 8Q2 14 10 15Q18 16 18 22Q18 29 10 29Q4 29 1 25",
  T: "M0 1H20M10 1V29",
  E: "M18 1H2V29H18M2 15H15",
  P: "M2 29V1H11Q19 1 19 9Q19 17 11 17H2",
  L: "M2 1V29H18",
  I: "M10 1V29",
  G: "M19 6Q16 1 10 1Q1 1 1 15Q1 29 10 29Q19 29 19 17H12",
  B: "M2 1V29H11Q19 29 19 22Q19 15 11 15H2M11 15Q17 15 17 8Q17 1 10 1H2",
  R: "M2 29V1H11Q19 1 19 8.5Q19 16 11 16H2M11 16L19 29",
  O: "M10 1Q1 1 1 15Q1 29 10 29Q19 29 19 15Q19 1 10 1Z",
  J: "M16 1V20Q16 29 8.5 29Q2 29 1 22",
  3: "M2 4Q5 1 10 1Q18 1 18 8Q18 14 9 14Q19 15 19 22Q19 29 10 29Q4 29 1 25",
  M: "M1 29V1L10 17L19 1V29",
  F: "M18 1H2V29M2 15H15",
  D: "M2 1V29H8Q19 29 19 15Q19 1 8 1Z",
  A: "M0 29L10 1L20 29M4 20H16",
  X: "M1 1L19 29M19 1L1 29",
  V: "M0 1L10 29L20 1",
  U: "M2 1V19Q2 29 10 29Q18 29 18 19V1",
  W: "M-1 1L4.5 29L10 8L15.5 29L21 1",
};
function band(word, colour) {
  const k = word.length > 5 ? 0.88 : 1, step = 29 * k, x0 = 128 - (word.length * step - 9 * k) / 2;
  const text = [...word].map((ch, i) => `<path transform="translate(${n(x0 + i * step)} ${n(212 - 15 * k)}) scale(${k})" d="${LETTERS[ch]}"/>`).join("");
  return `<path d="M38.5 181H217.5V232Q217.5 243.5 206 243.5H50Q38.5 243.5 38.5 232Z" fill="${colour}"/><g fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">${text}</g>`;
}

export function iconSvg(kind, small = false) {
  const own = FORMATS[kind];
  const pg = page(small, kind === "drawing" || own?.[3]);
  let defs = pg.defs, art;
  if (own) {
    if (kind === "gltf") defs += BALL;
    art = `<g transform="translate(${small ? 127 : 126} ${small ? 156 : 114})${small ? " scale(1.32)" : ""}">${own[2](small)}</g>` + (small ? "" : band(own[0], own[1]));
  } else if (kind === "plugin" || kind === "block") {
    art = `<g transform="translate(${kind === "plugin" ? 122 : 128} ${small ? 152 : 144})${small ? " scale(1.1)" : ""}">${(kind === "plugin" ? puzzle : block)(small)}</g>`;
  } else if (kind === "part" || kind === "results" || kind === "sldprt") {
    const P = kind === "sldprt" && !small ? iso(125, 103, 16.5) : small ? iso(116, 152, 27) : iso(127, 141, 22.5);
    const w = small ? 0 : 3;
    if (kind === "results") {
      // stress over the bracket: highest in the inside corner's web, low at the free ends
      const [, yb] = P(W, D, 0), [, yt] = P(0, 0, H);
      defs += `<linearGradient id="heat" gradientUnits="userSpaceOnUse" x1="0" y1="${n(yb)}" x2="0" y2="${n(yt)}">${HEAT.map((_, i) => `<stop offset="${i / 4}" stop-color="${heat(1 - i / 4)}"/>`).join("")}</linearGradient>`;
      const g = "url(#heat)";
      art = bracket(P, { top: g, left: g, right: g, line: "#0c1a2a" }, w || 4, !small);
    } else {
      art = bracket(P, kind === "part" ? CYAN : GOLD, w, true);
      if (kind === "sldprt" && !small) art += band("SLDPRT", "#7d6410");
    }
  } else if (kind === "assembly" || kind === "sldasm") {
    const sld = kind === "sldasm";
    defs += sld ? PIN.replace(AMBER.left, STEEL.left).replace(AMBER.top, STEEL.top).replace(AMBER.right, STEEL.right) : PIN;
    const P = small ? iso(116, 146, 27) : sld ? iso(125, 100, 14.5) : iso(127, 134, 19.5);
    const w = small ? 0 : 3;
    art = (small ? "" : box(P, [-0.45, -0.45, -0.75], [W + 0.45, D + 0.45, 0], STEEL, w)) + bracket(P, sld ? GOLD : CYAN, w, false) + pin(P, T, small ? 3.9 : 3.3, small ? 1.15 : HR, sld ? STEEL : AMBER, w);
    if (sld && !small) art += band("SLDASM", "#7d6410");
  } else if (kind === "step") {
    art = small ? stairs(iso(120, 158, 27), GREEN, 0, 2) : stairs(iso(124, 107, 17), GREEN, 3, 3) + band("STEP", "#1b7a41");
  } else if (kind === "stl") {
    art = small ? facets(124, 152, 84, VIOLET, 0) : facets(124, 108, 60, VIOLET, 3) + band("STL", "#6b3fb8");
  } else art = drawingViews(small);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256"><defs>${defs}</defs>${pg.svg}${art}</svg>\n`;
}

async function main() {
  const { chromium } = createRequire(import.meta.url)("playwright");
  const browser = await chromium.launch();
  const pg = await browser.newPage();
  fs.rmSync(OUT, { recursive: true, force: true });
  for (const kind of KINDS) {
    const name = `application-x-mobiuscad-${kind}`;
    const put = (size, data, ext) => {
      const dir = path.join(size, "mimetypes"); // as in /usr/share/icons/hicolor, which the package copies this folder to
      fs.mkdirSync(path.join(OUT, dir), { recursive: true });
      fs.writeFileSync(path.join(OUT, dir, `${name}.${ext}`), data);
    };
    put("scalable", iconSvg(kind), "svg");
    for (const px of SIZES) {
      const src = "data:image/svg+xml;base64," + Buffer.from(iconSvg(kind, px <= SMALL)).toString("base64");
      await pg.setViewportSize({ width: px, height: px });
      await pg.setContent(`<style>body{margin:0}img{display:block}</style><img src="${src}" width="${px}" height="${px}">`);
      put(`${px}x${px}`, await pg.screenshot({ omitBackground: true }), "png");
    }
  }
  await browser.close();
}
if (process.argv[1] === import.meta.filename) await main();
