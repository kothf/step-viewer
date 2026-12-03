// Flow analysis on every core (docs/FRS-flow.md, NFR-FL-023, NFR-FL-035). The solver's loops are "ops": a loop
// over items (cells, faces, rows) that writes only what belongs to its own items. An op runs in chunks of `CH`
// items; a chunk may return a number (its part of a sum), and the sum is always taken over the chunks in order.
// So the numbers are the same on one thread and on many, whoever runs which chunk.
//
// The arrays the ops work on live in one WebAssembly memory (a `Team` hands them out), shared with the helper
// threads of threads.ts when there are any. An op has its loop in TypeScript and, under the same name, in Rust
// (native/sim-kernel): the same operations in the same order, so the two give the same numbers bit for bit; the
// Rust one runs when every array of the call is in the memory.

import { helperCount, kernel, postHelpers, type ParJob } from "../sim/threads";
import { SIM_KERNEL } from "../sim/simKernel.wasm";
import { FLOW_KERNEL } from "./flowKernel.wasm";

export type Arr = Float64Array | Int32Array | Uint8Array;
/** A chunk of an op in TypeScript: arrays by their place in `ip`, whole numbers after them, reals in `fp`. */
export type OpFn = (A: Arr[], ip: Int32Array, fp: Float64Array, lo: number, hi: number) => number;
type RustFn = (ip: number, fp: number, lo: number, hi: number) => number;
interface Exports { memory?: WebAssembly.Memory; __stack_pointer?: WebAssembly.Global; __heap_base?: WebAssembly.Global; [k: string]: unknown }

/** Items per chunk: the unit of work and of every sum. */
export const CH = 4096;
/** An op goes to the helpers from this many items on. */
let parMin = 4 * CH;
export function setTeamFloor(n: number) { parMin = n; }

const ops: { name: string; fn: OpFn; na: number }[] = [];
/** Registers an op (at module load, so every thread has the same list): its name, loop and number of arrays. */
export function op(name: string, na: number, fn: OpFn): number { ops.push({ name, fn, na }); return ops.length - 1; }

let off = false;
/** Turns the Rust loops off (tests compare with the TypeScript ones). */
export function setFlowKernel(on: boolean) { off = !on; }
let stats = { runs: 0, shared: 0, joined: 0, rust: 0 };
export const teamStats = () => ({ ...stats });

const bytesOf = (b64: string) => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
const PAGE = 65536, IPN = 40, FPN = 16;
// ctl words
const NEXT = 0, DONE = 1, GEN = 2, STOP = 3, JOINED = 4, OP = 5, RUST = 6, CTL = 16;
const GEN_BITS = 11, IDX_BITS = 20, GENS = 1 << GEN_BITS, IDX_MASK = (1 << IDX_BITS) - 1;
const STACK = 1 << 16, SPIN = 4000;

interface TeamJob extends ParJob {
  mem: WebAssembly.Memory; mod: WebAssembly.Module;
  tctl: Int32Array; nOf: Int32Array; ipId: Int32Array; ipPtr: Int32Array; fp: Float64Array; red: Float64Array;
  arrs: Arr[]; stacks: Int32Array; count: Int32Array;
  /** The ops by number, as this thread numbers them (a helper may have loaded its modules in another order). */
  names: string[];
}
type Op = { name: string; fn: OpFn; na: number };
interface Shared { tab: Op[]; ctl: Int32Array; nOf: Int32Array; ipId: Int32Array; ipPtr: Int32Array; fp: Float64Array; red: Float64Array; arrs: Arr[]; count: Int32Array }

/** Claims and runs chunks of the current generation until none are left. */
function work(s: Shared, k: Exports | null) {
  const { ctl, nOf, ipId, fp, red, arrs } = s;
  for (;;) {
    const v = Atomics.add(ctl, NEXT, 1), g = v >>> IDX_BITS, i = v & IDX_MASK;
    const n = Atomics.load(nOf, g);
    if (i >= n) return;
    const o = s.tab[ctl[OP]], items = s.count[0], lo = i * CH, hi = Math.min(items, lo + CH);
    const rust = ctl[RUST] && k ? k[o.name] as RustFn | undefined : undefined;
    red[i] = rust ? rust(s.ipPtr.byteOffset, fp.byteOffset, lo, hi) : o.fn(arrs, ipId, fp, lo, hi);
    if (Atomics.add(ctl, DONE, 1) + 1 === n) Atomics.notify(ctl, DONE);
  }
}

kernel<TeamJob, { j: TeamJob; k: Exports | null }>("flowteam", {
  init(j) {
    let k: Exports | null = null;
    try { k = new WebAssembly.Instance(j.mod, { env: { memory: j.mem } }).exports as Exports; } catch { k = null; }
    return { j, k };
  },
  run({ j, k }, i) {
    // A stack of this thread's own in the shared memory.
    if (k?.__stack_pointer) k.__stack_pointer.value = j.stacks[i];
    const tab = j.names.map(n => { const o = ops.find(o => o.name === n); if (!o) throw new Error(`flow op ${n} is not loaded in this thread`); return o; });
    const s: Shared = { tab, ctl: j.tctl, nOf: j.nOf, ipId: j.ipId, ipPtr: j.ipPtr, fp: j.fp, red: j.red, arrs: j.arrs, count: j.count }, ctl = s.ctl;
    Atomics.add(ctl, JOINED, 1);
    let seen = 0;
    for (;;) {
      let g = Atomics.load(ctl, GEN);
      for (let q = 0; g === seen && q < SPIN; q++) g = Atomics.load(ctl, GEN);
      if (g !== seen) { seen = g; work(s, k); continue; }
      if (Atomics.load(ctl, STOP)) return;
      Atomics.wait(ctl, GEN, g, 100);
    }
  },
});

let keptShared: { k: Exports; mem: WebAssembly.Memory; mod: WebAssembly.Module; base: number } | null = null;
let keptOwn: { k: Exports; mem: WebAssembly.Memory; base: number } | null = null;

/** The arrays of one flow solve and the threads that work on them. */
export class Team {
  private k: Exports | null = null;
  private mem: WebAssembly.Memory | null = null;
  private mod: WebAssembly.Module | null = null;
  private at = 0; private end = 0;
  /** Whether the memory is shared with helper threads. */
  readonly shared: boolean;
  private arrs: Arr[] = [];
  private ids = new Map<Arr, number>();
  private s!: Shared;
  private gen = 0; private live = false; private dirty = true;
  private stacks: Int32Array | null = null;

  /** `bytes`: room for the arrays to come (a shared memory grows past it, a private one cannot); `maxItems`: the longest loop. */
  constructor(bytes: number, maxItems: number) {
    const helpers = off ? 0 : helperCount(), nred = Math.ceil(maxItems / CH) + 1;
    const extra = 4 * (CTL + GENS + 2 * IPN + 4) + 8 * (FPN + nred) + (helpers + 1) * STACK + 4 * PAGE;
    let shared = false;
    if (!off) {
      // One memory of each kind is kept and used again by the next team (a WebAssembly memory is only freed by the
      // collector, late): a new team takes the place of the one before, whose arrays must no longer be used.
      try {
        if (helpers > 0 && typeof SharedArrayBuffer !== "undefined") {
          if (!keptShared) {
            const mod = new WebAssembly.Module(bytesOf(FLOW_KERNEL));
            const mem = new WebAssembly.Memory({ initial: 32, maximum: 65535, shared: true });
            const k = new WebAssembly.Instance(mod, { env: { memory: mem } }).exports as Exports;
            keptShared = { k, mem, mod, base: (k.__heap_base!.value as number + 15) & ~15 };
          }
          const { k, mem, mod, base } = keptShared, need = Math.ceil((base + bytes + extra) / PAGE) - mem.buffer.byteLength / PAGE;
          if (need > 0) mem.grow(need);
          this.k = k; this.mem = mem; this.mod = mod; this.at = base; this.end = mem.buffer.byteLength; shared = true;
        }
      } catch { this.k = null; this.mem = null; }
      if (!this.k) {
        try {
          if (!keptOwn) {
            const k = new WebAssembly.Instance(new WebAssembly.Module(bytesOf(SIM_KERNEL))).exports as Exports;
            keptOwn = { k, mem: k.memory!, base: k.memory!.buffer.byteLength };
          }
          const { k, mem, base } = keptOwn, need = Math.ceil((base + bytes + extra) / PAGE) - mem.buffer.byteLength / PAGE;
          if (need > 0) mem.grow(need);
          this.k = k; this.mem = mem; this.at = base; this.end = mem.buffer.byteLength;
        } catch { this.k = null; this.mem = null; }
      }
    }
    this.shared = shared;
    const i32 = (n: number) => this.raw(4 * n, 4) as number, f64 = (n: number) => this.raw(8 * n, 8) as number;
    if (this.mem) {
      const b = this.mem.buffer;
      const ctl = new Int32Array(b, i32(CTL), CTL), nOf = new Int32Array(b, i32(GENS), GENS), ipId = new Int32Array(b, i32(IPN), IPN), ipPtr = new Int32Array(b, i32(IPN), IPN);
      const count = new Int32Array(b, i32(4), 4), fp = new Float64Array(b, f64(FPN), FPN), red = new Float64Array(b, f64(nred), nred);
      for (const a of [ctl, nOf, ipId, ipPtr, count, fp, red]) a.fill(0);
      this.s = { tab: ops, ctl, nOf, ipId, ipPtr, fp, red, arrs: this.arrs, count };
      if (shared) {
        this.stacks = new Int32Array(new SharedArrayBuffer(4 * helpers));
        for (let h = 0; h < helpers; h++) { const a = this.raw(STACK, 16); this.stacks[h] = a + STACK; }
      }
    } else {
      this.s = { tab: ops, ctl: new Int32Array(CTL), nOf: new Int32Array(GENS), ipId: new Int32Array(IPN), ipPtr: new Int32Array(IPN), fp: new Float64Array(FPN), red: new Float64Array(nred), arrs: this.arrs, count: new Int32Array(4) };
    }
  }

  /** A place of `n` bytes in the memory (−1 = none left in a private memory). */
  private raw(n: number, align: number): number {
    if (!this.mem) return -1;
    const a = (this.at + align - 1) & ~(align - 1);
    if (a + n > this.end) {
      if (!this.shared) return -1;
      try { this.mem.grow(Math.ceil((a + n - this.end) / PAGE) + 64); } catch { return -1; }
      this.end = this.mem.buffer.byteLength;
    }
    this.at = a + n;
    return a;
  }

  private outside = false;
  /** The arrays that lie in the memory (a shared memory that grew has a new buffer, so the buffer does not tell). */
  private own = new Set<Arr>();
  private add<T extends Arr>(a: T, own: boolean): T {
    if (own) this.own.add(a); else this.outside = true;
    this.ids.set(a, this.arrs.length); this.arrs.push(a); this.dirty = true;
    return a;
  }
  /** New arrays of zeros, in the memory where there is room. */
  f64(n: number): Float64Array { const a = this.raw(8 * n, 8); return this.add(a < 0 ? new Float64Array(n) : new Float64Array(this.mem!.buffer, a, n).fill(0), a >= 0); }
  i32(n: number): Int32Array { const a = this.raw(4 * n, 4); return this.add(a < 0 ? new Int32Array(n) : new Int32Array(this.mem!.buffer, a, n).fill(0), a >= 0); }
  u8(n: number): Uint8Array { const a = this.raw(n, 1); return this.add(a < 0 ? new Uint8Array(n) : new Uint8Array(this.mem!.buffer, a, n).fill(0), a >= 0); }
  /** Copies of arrays in the memory. */
  f64of(a: ArrayLike<number>): Float64Array { const o = this.f64(a.length); o.set(a); return o; }
  i32of(a: ArrayLike<number>): Int32Array { const o = this.i32(a.length); o.set(a); return o; }
  u8of(a: ArrayLike<number>): Uint8Array { const o = this.u8(a.length); o.set(a); return o; }

  private inMem(a: Arr) { return this.own.has(a); }

  /**
   * Runs an op over `n` items and returns the sum of its chunks' numbers, taken in order. `arrays` must come from
   * this team; `ints` and `reals` are the op's other arguments.
   */
  run(id: number, n: number, arrays: Arr[], ints: number[] = [], reals: number[] = []): number {
    if (n <= 0) return 0;
    const s = this.s, o = ops[id], nch = Math.ceil(n / CH);
    let rust = !off && !!this.k && typeof this.k[o.name] === "function";
    for (let q = 0; q < arrays.length; q++) {
      const a = arrays[q], i = this.ids.get(a);
      if (i === undefined) throw new Error(`flow op ${o.name}: array ${q} is not the team's`);
      s.ipId[q] = i;
      if (this.inMem(a)) s.ipPtr[q] = a.byteOffset; else rust = false;
    }
    for (let q = 0; q < ints.length; q++) s.ipId[arrays.length + q] = s.ipPtr[arrays.length + q] = ints[q];
    for (let q = 0; q < reals.length; q++) s.fp[q] = reals[q];
    stats.runs++;
    if (rust) stats.rust++;
    const red = s.red;
    if (this.shared && !this.outside && n >= parMin && helperCount() > 0) {
      if (this.dirty || !this.live) this.start();
      const ctl = s.ctl;
      ctl[OP] = id; ctl[RUST] = rust ? 1 : 0; s.count[0] = n;
      const gen = this.gen = this.gen % (GENS - 1) + 1;
      Atomics.store(s.nOf, gen, nch);
      Atomics.store(ctl, DONE, 0);
      Atomics.store(ctl, NEXT, gen << IDX_BITS);
      Atomics.store(ctl, GEN, gen);
      Atomics.notify(ctl, GEN);
      work(s, this.k);
      for (let q = 0; ; q++) { const d = Atomics.load(ctl, DONE); if (d >= nch) break; if (q > SPIN) Atomics.wait(ctl, DONE, d, 20); }
      Atomics.store(s.nOf, gen, 0);
      stats.shared++;
    } else {
      const f = rust ? this.k![o.name] as RustFn : null;
      for (let i = 0; i < nch; i++) {
        const lo = i * CH, hi = Math.min(n, lo + CH);
        red[i] = f ? f(s.ipPtr.byteOffset, s.fp.byteOffset, lo, hi) : o.fn(this.arrs, s.ipId, s.fp, lo, hi);
      }
    }
    let sum = 0;
    for (let i = 0; i < nch; i++) sum += red[i];
    return sum;
  }

  /** Hands the helpers the arrays as they are now. */
  private start() {
    this.release();
    const b = this.mem!.buffer, s = this.s;
    // After the memory grew, older views still hold their part; the helpers get views of the present buffer.
    const view = <T extends Arr>(a: T): T => new (a.constructor as new (b: ArrayBufferLike, o: number, n: number) => T)(b, a.byteOffset, a.length);
    const ctl = new Int32Array(b, this.raw(4 * CTL, 4), CTL).fill(0);
    this.s = { ...s, ctl };
    const job: TeamJob = {
      kind: "flowteam", n: helperCount(), ctl: new Int32Array(new SharedArrayBuffer(16)), mem: this.mem!, mod: this.mod!,
      tctl: ctl, nOf: view(s.nOf), ipId: view(s.ipId), ipPtr: view(s.ipPtr), fp: view(s.fp), red: view(s.red), count: view(s.count),
      arrs: this.arrs.map(a => this.inMem(a) ? view(a) : a), stacks: this.stacks!, names: ops.map(o => o.name),
    };
    s.nOf.fill(0);
    this.gen = 0;
    postHelpers(job);
    this.live = true; this.dirty = false;
  }

  private release() {
    if (!this.live) return;
    const ctl = this.s.ctl;
    stats.joined = Atomics.load(ctl, JOINED);
    Atomics.store(ctl, STOP, 1);
    Atomics.store(ctl, GEN, GENS);
    Atomics.notify(ctl, GEN);
    this.live = false;
  }

  /** Lets the helpers go (end of a solve). */
  stop() { this.release(); }
}
