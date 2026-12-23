// Draws the file type icons of the desktop app (part, assembly, drawing) as SVG and PNG
// into src-tauri/mime/icons/. Run `node scripts/file-icons.mjs` after changing the design
// and commit the result. The three share one bracket: alone, with a pin and a plate, and as
// drawing views. Up to 32 px a simpler picture is used, since thin lines blur there.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const OUT = path.join(import.meta.dirname, "..", "src-tauri", "mime", "icons");
export const KINDS = ["part", "assembly", "drawing"];
export const SIZES = [16, 22, 24, 32, 48, 64, 128, 256];
const SMALL = 32;

const CYAN = { top: "#9beaf6", left: "#38bdd3", right: "#1a8aa3", line: "#0b3b4d" };
const AMBER = { top: "#ffdc94", left: "#f5a838", right: "#c97a14", line: "#5a3305" };
const STEEL = { top: "#dfe8f1", left: "#a3b3c4", right: "#728499", line: "#2a3848" };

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

export function iconSvg(kind, small = false) {
  const pg = page(small, kind === "drawing");
  let defs = pg.defs, art;
  if (kind === "part") {
    const P = small ? iso(116, 152, 27) : iso(127, 141, 22.5);
    art = bracket(P, CYAN, small ? 0 : 3, true);
  } else if (kind === "assembly") {
    defs += PIN;
    const P = small ? iso(116, 146, 27) : iso(127, 134, 19.5);
    const w = small ? 0 : 3;
    art = (small ? "" : box(P, [-0.45, -0.45, -0.75], [W + 0.45, D + 0.45, 0], STEEL, w)) + bracket(P, CYAN, w, false) + pin(P, T, small ? 3.9 : 3.3, small ? 1.15 : HR, AMBER, w);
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
    const put = (dir, data, ext) => {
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
