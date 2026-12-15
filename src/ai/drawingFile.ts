// Drawing files for Part from a drawing (docs/FRS-ai.md FR-AI-020): a PDF's pages, a PNG or JPG, or a DXF drawn here,
// each as a picture to send to the model and a small thumbnail to pick from. PDF.js loads only when a PDF is opened.
import { readDxf } from "../sketch/dxf";
import { dxfTexts } from "./drawingIn";
import { dxfVector, vectorOfPage, type PageVector } from "./pdfVector";

export interface DrawingPage {
  thumb: string;
  /** Made on first use: the picture sent to the model. */
  picture(): Promise<string>;
  /** The page's own lines and circles (PDF and DXF), for hole centres; absent for a picture. */
  vector?(): Promise<PageVector | null>;
}
export interface DrawingFile { name: string; kind: "pdf" | "image" | "dxf"; pages: DrawingPage[]; dxf?: { texts: string[]; units: "mm" | "in" | "" } }

/** Longest side of the picture sent to the model, px. */
export const PICTURE_PX = 1600;
const THUMB_PX = 160;
export const DRAWING_ACCEPT = ".pdf,.png,.jpg,.jpeg,.dxf";

function canvasOf(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}
/** The source drawn on white, scaled so its longest side is at most `px`. */
function scaled(src: CanvasImageSource, w: number, h: number, px: number, type = "image/png"): string {
  const k = Math.min(1, px / Math.max(w, h));
  const c = canvasOf(w * k, h * k), g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL(type, 0.9);
}

async function imageOf(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 0); }
}

/** A DXF drawn black on white, fitted to `px`. */
function dxfPicture(text: string, px: number): string {
  const { shapes } = readDxf(text);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const take = (x: number, y: number) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const s of shapes) {
    if (s.t === "line") { take(...s.a); take(...s.b); }
    else { take(s.c[0] - s.r, s.c[1] - s.r); take(s.c[0] + s.r, s.c[1] + s.r); }
  }
  if (!Number.isFinite(x0)) { x0 = y0 = 0; x1 = y1 = 1; }
  const pad = 0.05 * Math.max(x1 - x0, y1 - y0, 1e-9), w = x1 - x0 + 2 * pad, h = y1 - y0 + 2 * pad;
  const k = px / Math.max(w, h), c = canvasOf(w * k, h * k), g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = "#000";
  g.lineWidth = Math.max(1, px / 800);
  const X = (x: number) => (x - x0 + pad) * k, Y = (y: number) => c.height - (y - y0 + pad) * k;
  for (const s of shapes) {
    g.beginPath();
    if (s.t === "line") { g.moveTo(X(s.a[0]), Y(s.a[1])); g.lineTo(X(s.b[0]), Y(s.b[1])); }
    else if (s.t === "circle") g.arc(X(s.c[0]), Y(s.c[1]), s.r * k, 0, 2 * Math.PI);
    else g.arc(X(s.c[0]), Y(s.c[1]), s.r * k, -s.a0, -s.a1, true);
    g.stroke();
  }
  return c.toDataURL("image/png");
}

async function pdfPages(data: ArrayBuffer): Promise<DrawingPage[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const worker = (await import("pdfjs-dist/legacy/build/pdf.worker.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(data) }).promise;
  const render = async (n: number, px: number, type?: string) => {
    const page = await doc.getPage(n);
    const v1 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: px / Math.max(v1.width, v1.height) });
    const c = canvasOf(vp.width, vp.height), g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: g, canvas: c, viewport: vp }).promise;
    page.cleanup();
    return c.toDataURL(type ?? "image/png", 0.9);
  };
  const pages: DrawingPage[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    let pic: Promise<string> | null = null, vec: Promise<PageVector | null> | null = null;
    pages.push({
      thumb: await render(n, THUMB_PX),
      picture: () => (pic ??= render(n, PICTURE_PX)),
      vector: () => (vec ??= doc.getPage(n).then(p => vectorOfPage(p as never)).catch(() => null)),
    });
  }
  return pages;
}

/** Reads a drawing file; throws an English message for a file it cannot read. */
export async function readDrawingFile(file: File): Promise<DrawingFile> {
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  if (ext === "pdf") {
    const pages = await pdfPages(await file.arrayBuffer()).catch(() => { throw new Error("This PDF could not be read"); });
    if (!pages.length) throw new Error("This PDF has no pages");
    return { name: file.name, kind: "pdf", pages };
  }
  if (ext === "png" || ext === "jpg" || ext === "jpeg") {
    const img = await imageOf(file).catch(() => { throw new Error("This picture could not be read"); });
    const w = img.naturalWidth, h = img.naturalHeight;
    const pic = scaled(img, w, h, PICTURE_PX, ext === "png" ? "image/png" : "image/jpeg");
    return { name: file.name, kind: "image", pages: [{ thumb: scaled(img, w, h, THUMB_PX), picture: async () => pic }] };
  }
  if (ext === "dxf") {
    const text = await file.text();
    if (!readDxf(text).shapes.length) throw new Error("This DXF has no lines, circles or arcs");
    const pic = dxfPicture(text, PICTURE_PX);
    const vec = dxfVector(readDxf(text).shapes);
    return { name: file.name, kind: "dxf", pages: [{ thumb: dxfPicture(text, THUMB_PX), picture: async () => pic, vector: async () => vec }], dxf: dxfTexts(text) };
  }
  throw new Error("Open a PDF, PNG, JPG or DXF drawing");
}
