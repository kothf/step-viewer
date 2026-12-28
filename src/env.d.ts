/// <reference types="vite/client" />
declare const __APP_VERSION__: string;
/** Hash of each file in occt/ (vite.config.ts): the "?v=" of its address. */
declare const __OCCT_MARKS__: Record<string, string>;
/** Hashes of the code that builds each kind of disk cache entry, plus `all` = every source (scripts/build-ids.mjs). */
declare const __BUILD_IDS__: Record<string, string>;
declare module "three/examples/jsm/libs/opentype.module.js" {
  interface PathCommand { type: "M" | "L" | "Q" | "C" | "Z"; x?: number; y?: number; x1?: number; y1?: number; x2?: number; y2?: number }
  interface Font { unitsPerEm: number; tables: { os2?: { sCapHeight?: number } }; getPath(text: string, x: number, y: number, size: number, opts?: { kerning?: boolean }): { commands: PathCommand[] } }
  export function parse(buf: ArrayBuffer): Font;
}
