// Flow analysis: the pressure solver's sparse loops in WebAssembly (native/sim-kernel, Rust; an instance of its own
// per thread). The solver's arrays live in the instance's memory, so a call copies nothing: an `Arena` hands out
// the places. The kernel makes the same numbers as the TypeScript loops in amg.ts, bit for bit.

import { SIM_KERNEL } from "../sim/simKernel.wasm";

export interface FlowKernel {
  memory: WebAssembly.Memory;
  fgs(n: number, ptr: number, col: number, val: number, diag: number, x: number, b: number, back: number): void;
  fres(n: number, ptr: number, col: number, val: number, diag: number, x: number, b: number, r: number): void;
  fmul(n: number, ptr: number, col: number, val: number, diag: number, x: number, y: number): void;
}

let inst: FlowKernel | null | undefined, off = false, base = 0, room = 0;

/** Turns the kernel off or on (tests compare it with the TypeScript loops). */
export function setFlowKernel(on: boolean) { off = !on; }

/** Where a solve's arrays come from: the kernel's memory while they fit in what was reserved, else ordinary arrays. */
export interface Arena {
  /** The kernel whose memory the arrays are in; null = ordinary arrays only. */
  k: FlowKernel | null;
  f64(n: number): Float64Array;
  i32(n: number): Int32Array;
}

/** Ordinary arrays. */
export const plainArena: Arena = { k: null, f64: n => new Float64Array(n), i32: n => new Int32Array(n) };

/**
 * An arena of `bytes` bytes in the kernel's memory. The memory never grows while the arena is in use (growing
 * would detach its arrays): what does not fit is an ordinary array, and the loops over it run in TypeScript.
 * A new arena takes the place of the one before, whose arrays must no longer be used.
 */
export function flowArena(bytes: number): Arena {
  if (off) return plainArena;
  if (inst === undefined) {
    try {
      const raw = Uint8Array.from(atob(SIM_KERNEL), c => c.charCodeAt(0));
      inst = new WebAssembly.Instance(new WebAssembly.Module(raw)).exports as unknown as FlowKernel;
      base = inst.memory.buffer.byteLength;
    } catch { inst = null; }
  }
  const k = inst;
  if (!k) return plainArena;
  if (bytes > room) {
    try { k.memory.grow(Math.ceil((bytes - room) / 65536)); } catch { return plainArena; }
    room = k.memory.buffer.byteLength - base;
  }
  let at = base;
  const end = base + bytes, take = (n: number) => {
    const a = at;
    if (a + n > end) return -1;
    at = a + ((n + 7) & ~7);
    return a;
  };
  return {
    k,
    f64(n) { const a = take(8 * n); return a < 0 ? new Float64Array(n) : new Float64Array(k.memory.buffer, a, n).fill(0); },
    i32(n) { const a = take(4 * n); return a < 0 ? new Int32Array(n) : new Int32Array(k.memory.buffer, a, n).fill(0); },
  };
}
