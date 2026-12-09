/**
 * DWG writer (FR-DWG-001…006, docs/FRS-mechanisms.md DW1): one drawing sheet as a DWG file of the R2000 format (AC1015),
 * written from the published Open Design Specification. It holds what `sheetDxf2000` writes: the same layers, line types,
 * text style and entities (LINE, ARC, CIRCLE, LWPOLYLINE, SOLID, TEXT) in model space, millimetres.
 * No library is used and none is shipped; LibreDWG's `dwgread` is only an offline check (tests/unit/dwg.test.ts).
 */
import type { Prim } from "./prims";
import { drawnSymbols, dxfText, LAYERS, LTYPES } from "./output";

export interface DwgOptions {
  /** Creation and update time (default: now). */
  date?: Date;
}
/** A sheet as a paper space layout of a DWG file. */
export interface DwgSheet { name: string; prims: Prim[]; W: number; H: number }
/** What a DWG file holds: model space with its box, the layouts (none = one empty "Layout1"), the layers (default: the drawing layers). */
interface DwgFile {
  prims: Prim[];
  lo: [number, number];
  hi: [number, number];
  layouts?: DwgSheet[];
  layers?: Record<string, { color: number; lt: string }>;
  date?: Date;
}

// ---------- bit stream ----------

/** The format's bit codes, most significant bit first (specification chapter 2). */
class Bits {
  buf = new Uint8Array(1024);
  /** Bits written. */
  n = 0;
  private f8 = new Float64Array(1);
  private u8 = new Uint8Array(this.f8.buffer);

  reset() { this.buf.fill(0, 0, (this.n + 7) >> 3); this.n = 0; }
  private room(bytes: number) {
    const need = ((this.n + 7) >> 3) + bytes + 1;
    if (need <= this.buf.length) return;
    const b = new Uint8Array(Math.max(need, this.buf.length * 2));
    b.set(this.buf);
    this.buf = b;
  }
  bit(v: number | boolean) {
    this.room(1);
    if (v) this.buf[this.n >> 3] |= 0x80 >> (this.n & 7);
    this.n++;
  }
  bb(v: number) { this.bit(v & 2); this.bit(v & 1); }
  /** A raw byte at any bit position. */
  rc(v: number) {
    this.room(2);
    const i = this.n >> 3, s = this.n & 7;
    v &= 0xff;
    if (!s) this.buf[i] = v;
    else { this.buf[i] |= v >> s; this.buf[i + 1] = (v << (8 - s)) & 0xff; }
    this.n += 8;
  }
  rs(v: number) { this.rc(v); this.rc(v >> 8); }
  rl(v: number) { this.rc(v); this.rc(v >> 8); this.rc(v >> 16); this.rc(v >>> 24); }
  rd(v: number) { this.f8[0] = v; for (let i = 0; i < 8; i++) this.rc(this.u8[i]); }
  /** Bit short: 0 and 256 take two bits, 1 to 255 a byte. */
  bs(v: number) {
    if (v === 0) this.bb(2);
    else if (v === 256) this.bb(3);
    else if (v > 0 && v < 256) { this.bb(1); this.rc(v); }
    else { this.bb(0); this.rs(v & 0xffff); }
  }
  bl(v: number) {
    if (v === 0) this.bb(2);
    else if (v > 0 && v < 256) { this.bb(1); this.rc(v); }
    else { this.bb(0); this.rl(v); }
  }
  bd(v: number) {
    if (v === 1) this.bb(1);
    else if (v === 0) this.bb(2);
    else { this.bb(0); this.rd(v); }
  }
  bd2(x: number, y: number) { this.bd(x); this.bd(y); }
  bd3(x: number, y: number, z: number) { this.bd(x); this.bd(y); this.bd(z); }
  rd2(x: number, y: number) { this.rd(x); this.rd(y); }
  /** A double against a default: nothing more when equal, else the whole double. */
  dd(v: number, def: number) {
    if (v === def) this.bb(0);
    else { this.bb(3); this.rd(v); }
  }
  tv(s: string) {
    this.bs(s.length);
    for (let i = 0; i < s.length; i++) this.rc(s.charCodeAt(i));
  }
  /** Handle reference: code, byte count, the value's bytes from the high end. */
  h(code: number, v: number) {
    const b: number[] = [];
    for (let x = v; x > 0; x = Math.floor(x / 256)) b.unshift(x & 0xff);
    this.rc((code << 4) | b.length);
    for (const x of b) this.rc(x);
  }
  /** Fill up to a whole byte. */
  pad() { this.n = (this.n + 7) & ~7; this.room(0); }
  /** OR a 32-bit number into zero bits written earlier. */
  patchRl(at: number, v: number) { const n = this.n; this.n = at; this.rl(v); this.n = n; }
  bytes(): Uint8Array { return this.buf.subarray(0, (this.n + 7) >> 3); }
}

/** Growing byte output of the whole file. */
class Out {
  buf = new Uint8Array(1 << 16);
  n = 0;
  private room(k: number) {
    if (this.n + k <= this.buf.length) return;
    const b = new Uint8Array(Math.max(this.n + k, this.buf.length * 2));
    b.set(this.buf.subarray(0, this.n));
    this.buf = b;
  }
  put(a: ArrayLike<number>) { this.room(a.length); this.buf.set(a, this.n); this.n += a.length; }
  byte(v: number) { this.room(1); this.buf[this.n++] = v & 0xff; }
  rs(v: number) { this.byte(v); this.byte(v >> 8); }
  rl(v: number) { this.byte(v); this.byte(v >> 8); this.byte(v >> 16); this.byte(v >>> 24); }
  setRl(at: number, v: number) { this.buf[at] = v & 0xff; this.buf[at + 1] = (v >> 8) & 0xff; this.buf[at + 2] = (v >> 16) & 0xff; this.buf[at + 3] = (v >>> 24) & 0xff; }
}

// ---------- check sums ----------

const CRC = new Uint16Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = c & 1 ? (c >> 1) ^ 0xa001 : c >> 1;
  CRC[i] = c;
}
/** The format's 16-bit check sum of `a[from..to)`. */
export function dwgCrc(a: Uint8Array, from: number, to: number, seed: number): number {
  let c = seed;
  for (let i = from; i < to; i++) c = (c >> 8) ^ CRC[(a[i] ^ c) & 0xff];
  return c;
}

const SENTINEL = {
  header: [0x95, 0xa0, 0x4e, 0x28, 0x99, 0x82, 0x1a, 0xe5, 0x5e, 0x41, 0xe0, 0x5f, 0x9d, 0x3a, 0x4d, 0x00],
  vars0: [0xcf, 0x7b, 0x1f, 0x23, 0xfd, 0xde, 0x38, 0xa9, 0x5f, 0x7c, 0x68, 0xb8, 0x4e, 0x6d, 0x33, 0x5f],
  vars1: [0x30, 0x84, 0xe0, 0xdc, 0x02, 0x21, 0xc7, 0x56, 0xa0, 0x83, 0x97, 0x47, 0xb1, 0x92, 0xcc, 0xa0],
  classes0: [0x8d, 0xa1, 0xc4, 0xb8, 0xc4, 0xa9, 0xf8, 0xc5, 0xc0, 0xdc, 0xf4, 0x5f, 0xe7, 0xcf, 0xb6, 0x8a],
  classes1: [0x72, 0x5e, 0x3b, 0x47, 0x3b, 0x56, 0x07, 0x3a, 0x3f, 0x23, 0x0b, 0xa0, 0x18, 0x30, 0x49, 0x75],
  image0: [0x1f, 0x25, 0x6d, 0x07, 0xd4, 0x36, 0x28, 0x28, 0x9d, 0x57, 0xca, 0x3f, 0x9d, 0x44, 0x10, 0x2b],
  image1: [0xe0, 0xda, 0x92, 0xf8, 0x2b, 0xc9, 0xd7, 0xd7, 0x62, 0xa8, 0x35, 0xc0, 0x62, 0xbb, 0xef, 0xd4],
};

// ---------- fixed handles ----------

/** Handles of the objects every file has (the numbers other programs' files use for them). */
const HD = {
  blockCtl: 0x1, layerCtl: 0x2, styleCtl: 0x3, ltypeCtl: 0x5, viewCtl: 0x6, ucsCtl: 0x7, vportCtl: 0x8, appidCtl: 0x9, dimCtl: 0xa, vxCtl: 0xb,
  root: 0xc, groups: 0xd, plotStyles: 0xe, placeholder: 0xf, layer0: 0x10, style: 0x11, appid: 0x12,
  byBlock: 0x14, byLayer: 0x15, continuous: 0x16, mlStyles: 0x17, mlStyle: 0x18, plotSettings: 0x19, layouts: 0x1a,
  psRec: 0x1b, psBlk: 0x1c, psEnd: 0x1d, psLayout: 0x1e, msRec: 0x1f, msBlk: 0x20, msEnd: 0x21, msLayout: 0x22,
  dimstyle: 0x27, vport: 0x28, free: 0x30,
};
const T = { text: 1, block: 4, endblk: 5, arc: 17, circle: 18, line: 19, solid: 31, dictionary: 42, blockCtl: 48, blockRec: 49, layerCtl: 50, layer: 51, styleCtl: 52, style: 53,
  ltypeCtl: 56, ltype: 57, viewCtl: 60, ucsCtl: 62, vportCtl: 64, vport: 65, appidCtl: 66, appid: 67, dimCtl: 68, dimstyle: 69, vxCtl: 70, mlstyle: 73, lwpolyline: 77,
  dictWdflt: 500, placeholder: 501, layout: 502 };
const CLASSES: [number, string, string][] = [[500, "AcDbDictionaryWithDefault", "ACDBDICTIONARYWDFLT"], [501, "AcDbPlaceHolder", "ACDBPLACEHOLDER"], [502, "AcDbLayout", "LAYOUT"]];

/** The dimension variables, written alike in the header and in the dimension style. */
function dimVars(w: Bits) {
  w.tv(""); w.tv("");
  for (const v of [1, 2.5, 0.625, 3.75, 1.25, 0, 0, 0, 0]) w.bd(v); // DIMSCALE … DIMTM
  for (let i = 0; i < 6; i++) w.bit(0); // DIMTOL … DIMSE2
  w.bs(1); w.bs(8); w.bs(0); // DIMTAD, DIMZIN, DIMAZIN
  for (const v of [2.5, 2.5, 0, 0.03937007874, 1, 0, 1, 0.625, 0]) w.bd(v); // DIMTXT … DIMALTRND
  w.bit(0); w.bs(3); w.bit(1); w.bit(0); w.bit(0); w.bit(0); // DIMALT, DIMALTD, DIMTOFL, DIMSAH, DIMTIX, DIMSOXD
  w.bs(0); w.bs(0); w.bs(0); // DIMCLRD/E/T
  for (const v of [0, 2, 2, 2, 3, 0, 0, 2, 44, 0, 0]) w.bs(v); // DIMADEC … DIMJUST
  w.bit(0); w.bit(0); // DIMSD1, DIMSD2
  for (const v of [0, 8, 0, 0]) w.bs(v); // DIMTOLJ … DIMALTTZ
  w.bit(0); w.bs(3); // DIMUPT, DIMATFIT
}

/**
 * One sheet as a DWG file (R2000). `prims` are the sheet's primitives in millimetres, y up, as `composeSheet` gives them.
 * Shaded fills and pictures are left out, as in the DXF exports; text outside ASCII is written as \U+XXXX.
 */
export function sheetDwg(prims: Prim[], W: number, H: number, opts: DwgOptions = {}): Uint8Array {
  return writeDwg({ prims, lo: [0, 0], hi: [W, H], date: opts.date });
}

/**
 * Every sheet in one DWG file (FR-DWG-012): a paper space layout per sheet, named as the sheets, in their order.
 * Model space holds sheet `shown` as well, since it is what a reader shows first (and all that some readers show).
 */
export function sheetsDwg(sheets: DwgSheet[], shown = 0, opts: DwgOptions = {}): Uint8Array {
  const m = sheets[shown] ?? sheets[0];
  return writeDwg({ prims: m?.prims ?? [], lo: [0, 0], hi: [m?.W ?? 1, m?.H ?? 1], layouts: sheets, date: opts.date });
}

/** A flat 2D drawing (section profile, flat pattern) as a DWG file (FR-DWG-011): its entities in model space on its own layers. */
export function entitiesDwg(ents: DwgEntity[], lo: [number, number], hi: [number, number], opts: DwgOptions = {}): Uint8Array {
  const layers: Record<string, { color: number; lt: string }> = {};
  for (const e of ents) layers[layerName(e.layer)] = { color: 7, lt: "CONTINUOUS" };
  const prims = ents.map((e): Prim => {
    const layer = layerName(e.layer) as Prim["layer"];
    if (e.kind === "line") return { t: "l", p: [e.a[0], e.a[1], e.b[0], e.b[1]], pen: "thin", layer };
    if (e.kind === "circle") return { t: "a", o: e.c, r: e.r, a0: 0, a1: 2 * Math.PI, pen: "thin", layer };
    if (e.kind === "arc") return { t: "a", o: e.c, r: e.r, a0: turn(e.a0), a1: turn(e.a1), pen: "thin", layer, part: true } as Prim;
    return { t: "p", p: e.pts.flat(), pen: "thin", layer, closed: e.closed };
  });
  const ok = lo.concat(hi).every(isFinite) && hi[0] > lo[0] && hi[1] > lo[1];
  return writeDwg({ prims, lo: ok ? lo : [0, 0], hi: ok ? hi : [1, 1], layers, date: opts.date });
}
type P2 = [number, number];
/** An angle within one turn from 0, as arcs are stored. */
const turn = (a: number) => { const t = a % (2 * Math.PI); return t < 0 ? t + 2 * Math.PI : t; };
/** The entities of `tools/profileExport.ts` drawings. */
export type DwgEntity =
  | { kind: "line"; a: P2; b: P2; layer: string }
  | { kind: "circle"; c: P2; r: number; layer: string }
  | { kind: "arc"; c: P2; r: number; a0: number; a1: number; layer: string }
  | { kind: "poly"; pts: P2[]; closed: boolean; layer: string };
/** A name a layer or a layout may have (before letters outside ASCII become \\U+XXXX): none of < > / \ " : ; ? * | , = ` and at most 255 characters. */
const cleanName = (s: string) => s.replace(/[<>/\\":;?*|,=`\x00-\x1f]/g, "_").trim().slice(0, 255);
const layerName = (s: string) => dxfText(cleanName(s)) || "0";
/** Layout names: as the sheets, made valid and different from each other and from "Model". */
export function layoutNames(names: string[]): string[] {
  const used = new Set(["model"]), out: string[] = [];
  for (const n of names) {
    const base = dxfText(cleanName(n)) || "Sheet";
    let s = base;
    for (let k = 2; used.has(s.toLowerCase()); k++) s = `${base} (${k})`;
    used.add(s.toLowerCase());
    out.push(s);
  }
  return out;
}

function writeDwg(file: DwgFile): Uint8Array {
  const [X0, Y0] = file.lo, [X1, Y1] = file.hi, W = X1 - X0, H = Y1 - Y0;
  const visible = (ps: Prim[]) => drawnSymbols(ps).filter(p => !(p.t === "i" || (p.t === "p" && p.gray !== undefined)));
  const sheets = file.layouts?.length ? file.layouts : [{ name: "Layout1", prims: [], W, H }];
  const names = layoutNames(sheets.map(s => s.name));
  const out = new Out();
  const w = new Bits();
  /** Handle → file address, in handle order. */
  const map: [number, number][] = [];

  // What the tables hold.
  const ltypes: { name: string; desc: string; pat: number[]; h: number }[] = [
    { name: "ByBlock", desc: "", pat: [], h: HD.byBlock }, { name: "ByLayer", desc: "", pat: [], h: HD.byLayer }, { name: "Continuous", desc: "Solid line", pat: [], h: HD.continuous }];
  let next = HD.free;
  for (const [k, v] of Object.entries(LTYPES)) if (k !== "CONTINUOUS") ltypes.push({ name: k, desc: v.desc, pat: v.pat, h: next++ });
  const ltypeOf = (name: string) => (ltypes.find(l => l.name === name) ?? ltypes[2]).h;
  const layers: { name: string; color: number; lt: number; h: number }[] = [{ name: "0", color: 7, lt: HD.continuous, h: HD.layer0 }];
  for (const [k, l] of Object.entries(file.layers ?? LAYERS)) if (k !== "0") layers.push({ name: k, color: l.color, lt: l.lt === "CONTINUOUS" ? HD.continuous : ltypeOf(l.lt), h: next++ });
  const layerOf = new Map(layers.map(l => [l.name, l.h]));
  /** Model space, then a paper space per layout: the first is the file's `*Paper_Space`, the others `*Paper_Space0`, … */
  interface Space { name: string; mode: number; rec: number; blk: number; end: number; layout: number; tab: string; W: number; H: number; lo: [number, number]; drawn: Prim[]; first: number }
  const spaces: Space[] = [{ name: "*Model_Space", mode: 2, rec: HD.msRec, blk: HD.msBlk, end: HD.msEnd, layout: HD.msLayout, tab: "Model", W, H, lo: [X0, Y0], drawn: visible(file.prims), first: 0 }];
  sheets.forEach((sh, i) => spaces.push(i === 0
    ? { name: "*Paper_Space", mode: 1, rec: HD.psRec, blk: HD.psBlk, end: HD.psEnd, layout: HD.psLayout, tab: names[i], W: sh.W, H: sh.H, lo: [0, 0], drawn: visible(sh.prims), first: 0 }
    : { name: `*Paper_Space${i - 1}`, mode: 0, rec: next++, blk: next++, end: next++, layout: next++, tab: names[i], W: sh.W, H: sh.H, lo: [0, 0], drawn: visible(sh.prims), first: 0 }));
  for (const sp of spaces) { sp.first = next; next += sp.drawn.length; }
  const seed = next;

  // ----- objects -----
  /** Starts an object: type, room for the bit size, handle, no extended data. Returns where the bit size goes. */
  const begin = (type: number, handle: number): number => {
    w.reset();
    w.bs(type);
    const at = w.n;
    w.rl(0);
    w.h(0, handle);
    w.bs(0);
    map.push([handle, out.n]);
    return at;
  };
  /** Ends an object: the bit size is where its handles start (`hdl`); length in front, check sum behind. */
  const end = (at: number, hdl: number) => {
    w.patchRl(at, hdl);
    w.pad();
    const b = w.bytes(), from = out.n;
    let size = b.length;
    // Modular short: 15 bits per word, the top bit says another word follows.
    while (size >= 0x8000) { out.rs((size & 0x7fff) | 0x8000); size >>= 15; }
    out.rs(size);
    out.put(b);
    out.rs(dwgCrc(out.buf, from, out.n, 0xc0c1));
  };
  /** An object that is not an entity: `data` writes its fields, `handles` its references after owner and extension dictionary. */
  const object = (type: number, handle: number, owner: number, data: () => void, handles: () => void = () => {}, reactor = 0) => {
    const at = begin(type, handle);
    w.bl(reactor ? 1 : 0);
    data();
    const hdl = w.n;
    w.h(4, owner);
    if (reactor) w.h(4, reactor);
    w.h(3, 0);
    handles();
    end(at, hdl);
  };
  /** A symbol table: its records, then what it owns besides them. */
  const control = (type: number, handle: number, entries: number[], more: number[] = [], extra: () => void = () => {}) =>
    object(type, handle, 0, () => { w.bl(entries.length); extra(); }, () => { for (const e of entries) w.h(2, e); for (const e of more) w.h(3, e); });
  /** A symbol table record's common start: name and the external reference flags. */
  const named = (name: string) => { w.tv(name); w.bit(1); w.bs(0); w.bit(0); };
  /**
   * An entity of model space (`mode` 2) or paper space (1). `prev`/`next` < 0 = its neighbours in the chain are the handles
   * just below and above its own.
   */
  const entity0 = (type: number, handle: number, layer: number, mode: number, prev: number, nextH: number, data: () => void, handles: () => void = () => {}, owner = 0) => {
    const at = begin(type, handle);
    const chained = prev < 0;
    w.bit(0); w.bb(mode); w.bl(0); w.bit(chained);
    w.bs(256); w.bd(1); w.bb(0); w.bb(0); w.bs(0); w.rc(0x1d);
    data();
    const hdl = w.n;
    if (mode === 0) w.h(4, owner);
    w.h(3, 0);
    if (!chained) { w.h(4, prev); w.h(4, nextH); }
    w.h(5, layer);
    handles();
    end(at, hdl);
  };
  const dictionary = (handle: number, owner: number, items: [string, number][], type = T.dictionary, more: () => void = () => {}) =>
    object(type, handle, owner, () => { w.bl(items.length); w.bs(1); w.rc(0); for (const [k] of items) w.tv(k); }, () => { for (const [, h] of items) w.h(2, h); more(); }, owner);
  const blockRec = (handle: number, name: string, blk: number, endblk: number, a: number, b: number, layout: number) =>
    object(T.blockRec, handle, HD.blockCtl, () => {
      named(name);
      for (let i = 0; i < 5; i++) w.bit(0);
      w.bd3(0, 0, 0); w.tv(""); w.rc(0); w.tv(""); w.bl(0);
    }, () => { w.h(5, 0); w.h(3, blk); w.h(4, a); w.h(4, b); w.h(3, endblk); w.h(5, layout); });
  const layout = (handle: number, name: string, order: number, rec: number, vp: number, W: number, H: number, X0 = 0, Y0 = 0) =>
    object(T.layout, handle, HD.layouts, () => {
      w.tv(""); w.tv("none_device"); w.bs(0x2a0);
      w.bd(0); w.bd(0); w.bd(0); w.bd(0); w.bd(W); w.bd(H);
      w.tv(""); w.bd2(0, 0); w.bs(1); w.bs(0); w.bs(1);
      w.bd2(0, 0); w.bd2(0, 0); w.tv(""); w.bd(1); w.bd(1); w.tv(""); w.bs(16); w.bd(1); w.bd2(0, 0);
      w.tv(name); w.bs(order); w.bs(1);
      w.bd3(0, 0, 0); w.rd2(X0, Y0); w.rd2(X0 + W, Y0 + H); w.bd3(0, 0, 0); w.bd3(1, 0, 0); w.bd3(0, 1, 0); w.bd(0); w.bs(0);
      w.bd3(X0, Y0, 0); w.bd3(X0 + W, Y0 + H, 0);
    }, () => { w.h(4, rec); w.h(4, vp); w.h(5, 0); w.h(5, 0); }, HD.layouts);

  /** Every object, keyed by handle, so that they go out in handle order. */
  const jobs = new Map<number, () => void>();
  jobs.set(HD.blockCtl, () => control(T.blockCtl, HD.blockCtl, spaces.slice(2).map(s => s.rec), [HD.msRec, HD.psRec]));
  jobs.set(HD.layerCtl, () => control(T.layerCtl, HD.layerCtl, layers.map(l => l.h)));
  jobs.set(HD.styleCtl, () => control(T.styleCtl, HD.styleCtl, [HD.style]));
  jobs.set(HD.ltypeCtl, () => control(T.ltypeCtl, HD.ltypeCtl, ltypes.slice(2).map(l => l.h), [HD.byBlock, HD.byLayer]));
  jobs.set(HD.viewCtl, () => control(T.viewCtl, HD.viewCtl, []));
  jobs.set(HD.ucsCtl, () => control(T.ucsCtl, HD.ucsCtl, []));
  jobs.set(HD.vportCtl, () => control(T.vportCtl, HD.vportCtl, [HD.vport]));
  jobs.set(HD.appidCtl, () => control(T.appidCtl, HD.appidCtl, [HD.appid]));
  jobs.set(HD.dimCtl, () => control(T.dimCtl, HD.dimCtl, [HD.dimstyle], [], () => w.rc(0)));
  jobs.set(HD.vxCtl, () => control(T.vxCtl, HD.vxCtl, []));
  jobs.set(HD.root, () => object(T.dictionary, HD.root, 0, () => {
    w.bl(5); w.bs(1); w.rc(0);
    for (const k of ["ACAD_GROUP", "ACAD_LAYOUT", "ACAD_MLINESTYLE", "ACAD_PLOTSETTINGS", "ACAD_PLOTSTYLENAME"]) w.tv(k);
  }, () => { for (const h of [HD.groups, HD.layouts, HD.mlStyles, HD.plotSettings, HD.plotStyles]) w.h(2, h); }));
  jobs.set(HD.groups, () => dictionary(HD.groups, HD.root, []));
  jobs.set(HD.plotStyles, () => dictionary(HD.plotStyles, HD.root, [["Normal", HD.placeholder]], T.dictWdflt, () => w.h(5, HD.placeholder)));
  jobs.set(HD.placeholder, () => object(T.placeholder, HD.placeholder, HD.plotStyles, () => {}, () => {}, HD.plotStyles));
  jobs.set(HD.style, () => object(T.style, HD.style, HD.styleCtl, () => {
    named("Standard"); w.bit(0); w.bit(0); w.bd(0); w.bd(1); w.bd(0); w.rc(0); w.bd(2.5); w.tv("txt"); w.tv("");
  }, () => w.h(5, 0)));
  jobs.set(HD.appid, () => object(T.appid, HD.appid, HD.appidCtl, () => { named("ACAD"); w.rc(0); }, () => w.h(5, 0)));
  for (const lt of ltypes) jobs.set(lt.h, () => object(T.ltype, lt.h, HD.ltypeCtl, () => {
    named(lt.name); w.tv(lt.desc); w.bd(lt.pat.reduce((t, v) => t + Math.abs(v), 0)); w.rc(65); w.rc(lt.pat.length);
    for (const v of lt.pat) { w.bd(v); w.bs(0); w.rd(0); w.rd(0); w.bd(1); w.bd(0); w.bs(0); }
    for (let i = 0; i < 256; i++) w.rc(0);
  }, () => { w.h(5, 0); for (let i = 0; i < lt.pat.length; i++) w.h(5, 0); }));
  for (const l of layers) jobs.set(l.h, () => object(T.layer, l.h, HD.layerCtl, () => {
    named(l.name); w.bs(0x3f0); w.bs(l.color); // plotted, default line weight
  }, () => { w.h(5, 0); w.h(5, HD.placeholder); w.h(5, l.lt); }));
  jobs.set(HD.mlStyles, () => dictionary(HD.mlStyles, HD.root, [["Standard", HD.mlStyle]]));
  jobs.set(HD.mlStyle, () => object(T.mlstyle, HD.mlStyle, HD.mlStyles, () => {
    w.tv("STANDARD"); w.tv(""); w.bs(0); w.bs(256); w.bd(Math.PI / 2); w.bd(Math.PI / 2); w.rc(2);
    w.bd(0.5); w.bs(256); w.bs(32767); w.bd(-0.5); w.bs(256); w.bs(32767);
  }, () => {}, HD.mlStyles));
  jobs.set(HD.plotSettings, () => dictionary(HD.plotSettings, HD.root, []));
  jobs.set(HD.layouts, () => dictionary(HD.layouts, HD.root, spaces.map((sp): [string, number] => [sp.tab, sp.layout]).sort((p, q) => (p[0] < q[0] ? -1 : 1))));
  spaces.forEach((sp, i) => {
    const n = sp.drawn.length;
    jobs.set(sp.rec, () => blockRec(sp.rec, sp.name, sp.blk, sp.end, n ? sp.first : 0, n ? sp.first + n - 1 : 0, sp.layout));
    jobs.set(sp.blk, () => entity0(T.block, sp.blk, HD.layer0, sp.mode, 0, 0, () => w.tv(sp.name), () => {}, sp.rec));
    jobs.set(sp.end, () => entity0(T.endblk, sp.end, HD.layer0, sp.mode, 0, 0, () => {}, () => {}, sp.rec));
    jobs.set(sp.layout, () => layout(sp.layout, sp.tab, i, sp.rec, i ? 0 : HD.vport, sp.W, sp.H, sp.lo[0], sp.lo[1]));
  });
  jobs.set(HD.dimstyle, () => object(T.dimstyle, HD.dimstyle, HD.dimCtl, () => {
    named("Standard"); dimVars(w); w.bs(-2); w.bs(-2); w.bit(0);
  }, () => { w.h(5, 0); w.h(5, HD.style); w.h(5, 0); w.h(5, 0); w.h(5, 0); w.h(5, 0); }));
  jobs.set(HD.vport, () => object(T.vport, HD.vport, HD.vportCtl, () => {
    named("*Active");
    w.bd(H * 1.1); w.bd(W * 1.1); w.rd2(X0 + W / 2, Y0 + H / 2); w.bd3(0, 0, 0); w.bd3(0, 0, 1); w.bd(0); w.bd(50); w.bd(0); w.bd(0);
    w.bb(0); w.bb(0); w.rc(0); w.rd2(0, 0); w.rd2(1, 1); w.bit(0); w.bs(100); w.bit(1); w.bb(3); w.bit(0); w.rd2(10, 10);
    w.bit(0); w.bit(0); w.bs(0); w.bd(0); w.rd2(0, 0); w.rd2(10, 10); w.bit(0); w.bit(1);
    w.bd3(0, 0, 0); w.bd3(1, 0, 0); w.bd3(0, 1, 0); w.bd(0); w.bs(0);
  }, () => { w.h(5, 0); w.h(5, 0); w.h(5, 0); }));

  // ----- file header (addresses filled in at the end) -----
  for (const c of "AC1015") out.byte(c.charCodeAt(0));
  out.put([0, 0, 0, 0, 0, 0, 1]);
  const imageAt = out.n; out.rl(0);
  out.byte(0x17); out.byte(0); // version bytes
  out.rs(30); // code page ANSI_1252
  const NSEC = 5;
  out.rl(NSEC);
  const locAt = out.n;
  for (let i = 0; i < NSEC; i++) { out.byte(i); out.rl(0); out.rl(0); }
  const headCrcAt = out.n; out.rs(0);
  out.put(SENTINEL.header);
  const locate = (i: number, at: number, size: number) => { out.setRl(locAt + 9 * i + 1, at); out.setRl(locAt + 9 * i + 5, size); };

  // ----- header variables -----
  const section = (s0: number[], s1: number[], fill: () => void): [number, number] => {
    const at = out.n;
    out.put(s0);
    w.reset();
    fill();
    w.pad();
    const b = w.bytes(), from = out.n;
    out.rl(b.length);
    out.put(b);
    out.rs(dwgCrc(out.buf, from, out.n, 0xc0c1));
    out.put(s1);
    return [at, out.n - at];
  };
  const date = file.date ?? new Date();
  // Drawing dates count days that change at local midnight (Julian day number of that noon), plus milliseconds of the day.
  const jd = (date.getTime() - date.getTimezoneOffset() * 60000) / 86400000 + 2440588, day = Math.floor(jd), ms = Math.min(86399999, Math.round((jd - day) * 86400000));
  const space = (ext: boolean) => {
    w.bd3(0, 0, 0);
    if (ext) { w.bd3(X0, Y0, 0); w.bd3(X1, Y1, 0); w.rd2(X0, Y0); w.rd2(X1, Y1); }
    else { w.bd3(1e20, 1e20, 1e20); w.bd3(-1e20, -1e20, -1e20); w.rd2(0, 0); w.rd2(sheets[0].W, sheets[0].H); }
    w.bd(0);
    w.bd3(0, 0, 0); w.bd3(1, 0, 0); w.bd3(0, 1, 0);
    w.h(5, 0); w.h(5, 0); w.bs(0); w.h(5, 0);
    for (let i = 0; i < 6; i++) w.bd3(0, 0, 0);
  };
  locate(0, ...section(SENTINEL.vars0, SENTINEL.vars1, () => {
    w.bd(412148564080.0); w.bd(1); w.bd(1); w.bd(1);
    w.tv("m"); w.tv(""); w.tv(""); w.tv("");
    w.bl(24); w.bl(0);
    w.h(5, 0); // current viewport entity header
    for (const v of [1, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 0, 0, 1, 1, 0, 1, 0, 0]) w.bit(v); // DIMASO … PELLIPSE (TILEMODE on)
    for (const v of [1, 3020, 2, 4, 0, 0, 1, 0, 0, 0, 0, 0, 0, 8, 6, 6, 6, 6, 6, 6, 3, 70, 0, 64, 4, 0, 50]) w.bs(v); // PROXYGRAPHICS … TEXTQLTY
    for (const v of [1, 2.5, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 20, 1]) w.bd(v); // LTSCALE … CELTSCALE
    w.tv(".");
    w.bl(day); w.bl(ms); w.bl(day); w.bl(ms); w.bl(0); w.bl(0); w.bl(0); w.bl(0); // created, updated, editing time, user timer
    w.bs(256); // CECOLOR by layer
    w.h(0, seed);
    w.h(5, HD.layer0); w.h(5, HD.style); w.h(5, HD.byLayer); w.h(5, HD.dimstyle); w.h(5, HD.mlStyle);
    w.bd(0); // PSVPSCALE
    space(false); // paper space
    space(true); // model space: extents and limits = the sheet
    dimVars(w);
    w.h(5, HD.style); w.h(5, 0); w.h(5, 0); w.h(5, 0); w.h(5, 0); // DIMTXSTY, DIMLDRBLK, DIMBLK, DIMBLK1, DIMBLK2
    w.bs(-2); w.bs(-2);
    for (const h of [HD.blockCtl, HD.layerCtl, HD.styleCtl, HD.ltypeCtl, HD.viewCtl, HD.ucsCtl, HD.vportCtl, HD.appidCtl, HD.dimCtl, HD.vxCtl]) w.h(3, h);
    w.h(5, HD.groups); w.h(5, HD.mlStyles); w.h(3, HD.root);
    w.bs(1); w.bs(70); w.tv(""); w.tv("");
    w.h(5, HD.layouts); w.h(5, HD.plotSettings); w.h(5, HD.plotStyles);
    w.bl(0x2a1d); // line weight by layer, round caps and joins, line weights not shown, extended names, colour-dependent plot styles
    w.bs(4); // INSUNITS millimetres
    w.bs(0); // CEPSNTYPE
    w.tv(""); w.tv("");
    w.h(5, HD.psRec); w.h(5, HD.msRec); w.h(5, HD.byLayer); w.h(5, HD.byBlock); w.h(5, HD.continuous);
    w.bs(0); w.bs(0); w.bs(0); w.bs(0);
  }));

  // ----- classes -----
  locate(1, ...section(SENTINEL.classes0, SENTINEL.classes1, () => {
    for (const [num, cpp, dxf] of CLASSES) { w.bs(num); w.bs(0); w.tv("ObjectDBX Classes"); w.tv(cpp); w.tv(dxf); w.bit(0); w.bs(0x1f3); }
  }));
  for (let i = 0; i < 0x200; i++) out.byte(0);

  // ----- objects, in handle order -----
  for (const hd of [...jobs.keys()].sort((a, b) => a - b)) jobs.get(hd)!();
  const layerH = (name: string) => layerOf.get(name) ?? HD.layer0;
  for (const sp of spaces) sp.drawn.forEach((p, i) => {
    const drawn = sp.drawn, hd = sp.first + i, mode = sp.mode;
    const entity = (type: number, handle: number, layer: number, _m: number, prev: number, nextH: number, data: () => void, handles: () => void = () => {}) =>
      entity0(type, handle, layer, mode, prev, nextH, data, handles, sp.rec);
    // The ends of the chain name their neighbours; the others are linked by their handle numbers.
    const edge = i === 0 || i === drawn.length - 1;
    const prev = edge ? (i === 0 ? 0 : hd - 1) : -1, nx = edge ? (i === drawn.length - 1 ? 0 : hd + 1) : -1;
    const lay = layerH(p.layer);
    if (p.t === "l") {
      entity(T.line, hd, lay, 2, prev, nx, () => { w.bit(1); w.rd(p.p[0]); w.dd(p.p[2], p.p[0]); w.rd(p.p[1]); w.dd(p.p[3], p.p[1]); w.bit(1); w.bit(1); });
    } else if (p.t === "a") {
      const full = !(p as { part?: boolean }).part && p.a1 - p.a0 >= 2 * Math.PI - 1e-9;
      entity(full ? T.circle : T.arc, hd, lay, 2, prev, nx, () => {
        w.bd3(p.o[0], p.o[1], 0); w.bd(p.r); w.bit(1); w.bit(1);
        if (!full) { w.bd(p.a0); w.bd(p.a1); }
      });
    } else if (p.t === "p" && p.fill && p.p.length >= 6 && p.p.length <= 8) {
      // A filled arrowhead: SOLID takes its corners in Z order (1, 2, 4, 3).
      const q = p.p, k = q.length / 2, c = (j: number) => { const m = Math.min(j, k - 1); w.rd2(q[2 * m], q[2 * m + 1]); };
      entity(T.solid, hd, lay, 2, prev, nx, () => { w.bit(1); w.bd(0); c(0); c(1); c(3); c(2); w.bit(1); });
    } else if (p.t === "p") {
      entity(T.lwpolyline, hd, lay, 2, prev, nx, () => {
        const q = p.p;
        w.bs(p.closed ? 512 : 0); w.bl(q.length / 2);
        w.rd2(q[0], q[1]);
        for (let j = 2; j < q.length; j += 2) { w.dd(q[j], q[j - 2]); w.dd(q[j + 1], q[j - 1]); }
      });
    } else if (p.t === "t") {
      const plain = p.al === "l";
      entity(T.text, hd, lay, 2, prev, nx, () => {
        // Left out: elevation, oblique angle, width factor, generation, vertical alignment; and what this text does not need.
        w.rc(0x01 | 0x04 | 0x10 | 0x20 | 0x80 | (plain ? 0x02 | 0x40 : 0) | (p.rot ? 0 : 0x08));
        w.rd2(p.x, p.y);
        if (!plain) { w.dd(p.x, p.x); w.dd(p.y, p.y); }
        w.bit(1); w.bit(1);
        if (p.rot) w.rd(p.rot * Math.PI / 180);
        w.rd(p.h);
        w.tv(dxfText(p.s));
        if (!plain) w.bs(p.al === "c" ? 1 : 2);
      }, () => w.h(5, HD.style));
    }
  });

  // ----- object map: handle and address steps, in sections of at most 2032 bytes -----
  map.sort((a, b) => a[0] - b[0]);
  const mapAt = out.n;
  const mc = (v: number, to: number[]) => { // modular char, unsigned
    while (v >= 0x80) { to.push((v & 0x7f) | 0x80); v = Math.floor(v / 128); }
    to.push(v);
  };
  const mcs = (v: number, to: number[]) => { // modular char, signed: the last byte's 0x40 is the sign
    const neg = v < 0;
    v = Math.abs(v);
    while (v >= 0x40) { to.push((v & 0x7f) | 0x80); v = Math.floor(v / 128); }
    to.push(v | (neg ? 0x40 : 0));
  };
  const flush = (sec: number[]) => {
    const from = out.n, size = sec.length + 2;
    out.byte(size >> 8); out.byte(size);
    out.put(sec);
    const c = dwgCrc(out.buf, from, out.n, 0xc0c1);
    out.byte(c >> 8); out.byte(c);
  };
  let sec: number[] = [], lh = 0, la = 0;
  for (const [hd, at] of map) {
    const one: number[] = [];
    mc(hd - lh, one); mcs(at - la, one);
    if (sec.length + one.length > 2030) {
      flush(sec);
      sec = []; one.length = 0;
      mc(hd, one); mcs(at, one);
    }
    for (const x of one) sec.push(x);
    lh = hd; la = at;
  }
  if (sec.length) flush(sec);
  flush([]);
  locate(2, mapAt, out.n - mapAt);
  locate(3, 0, 0);

  // ----- measurement: metric -----
  locate(4, out.n, 4);
  out.rs(0); out.rs(1);

  // ----- no preview picture -----
  out.setRl(imageAt, out.n);
  out.put(SENTINEL.image0); out.rl(1); out.byte(0); out.put(SENTINEL.image1);

  const crc = dwgCrc(out.buf, 0, headCrcAt, 0) ^ 0x3cc4;
  out.buf[headCrcAt] = crc & 0xff; out.buf[headCrcAt + 1] = crc >> 8;
  return out.buf.slice(0, out.n);
}
