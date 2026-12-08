// The desktop app's self-test (FRS-desktop-win-mac, ST-1..ST-10): `mobiuscad --self-test <out.json> [file]`. The
// shell starts as usual, the page runs these checks, hands the answers to `self_test_done` (written to out.json)
// and the app ends. CI runs it on Linux, Windows and macOS after installing the package; a person can run it too
// when the app seems slow (are the app's own solvers in use?). Loaded only when the shell says a self-test runs.

import { desktopCall } from "./desktop";

export interface SelfTestInfo { ms: number; os: string; arch: string }
interface Check { id: string; ok: boolean; detail: string; ms: number }

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

async function nativeInfo(): Promise<{ threads?: number; mem?: number; import?: boolean; flow?: boolean } | null> {
  try {
    const r = await fetch("/native/info", { headers: { "X-MC-Native": "1" } });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

/** Runs the checks; `files` = the names of the files given on the command line. */
export async function runSelfTest(info: SelfTestInfo, files: () => string[]): Promise<void> {
  const checks: Check[] = [];
  const check = async (id: string, fn: () => Promise<[boolean, string]> | [boolean, string]) => {
    const t = performance.now();
    let ok = false, detail = "";
    try { [ok, detail] = await fn(); } catch (e) { detail = `error: ${(e as Error).message ?? e}`; }
    checks.push({ id, ok, detail, ms: Math.round(performance.now() - t) });
  };
  await check("ST-1 served by the app", () => [location.hostname === "127.0.0.1", location.origin]);
  await check("ST-2 cross-origin isolated", () => [crossOriginIsolated && typeof SharedArrayBuffer === "function", `crossOriginIsolated ${crossOriginIsolated}, SharedArrayBuffer ${typeof SharedArrayBuffer}`]);
  await check("ST-3 cores", () => [(navigator.hardwareConcurrency || 1) >= 2, `${navigator.hardwareConcurrency}`]);
  await check("ST-4 WebGL 2", () => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const r = gl?.getParameter(gl.RENDERER);
    return [!!gl, gl ? String(r) : "no WebGL 2 context"];
  });
  const ni = await nativeInfo();
  await check("ST-5 native solvers", () => [!!ni && (ni.threads ?? 0) >= 2 && (ni.mem ?? 0) > 1e9, JSON.stringify(ni)]);
  await check("ST-6 native factor equals WebAssembly", async () => {
    const { simBench } = await import("./sim/bench");
    const a = await simBench({ kind: "static", passes: 2, native: true }), b = await simBench({ kind: "static", passes: 2, native: false });
    const ea = a.passes.map(p => p.energy), eb = b.passes.map(p => p.energy), used = (a.threads as { native?: number }).native ?? 0;
    return [used > 0 && ea.length > 0 && ea.every((e, i) => e === eb[i]), `native factors ${used}, energies ${ea.join(", ")} / ${eb.join(", ")}, ${a.total} / ${b.total} ms`];
  });
  await check("ST-7 native flow equals the page", async () => {
    const { flowBench } = await import("./flow/bench");
    const o = { laminar: true, nr: 6, len: 12, iterations: 20, re: 200 };
    const end = (log: unknown[]) => log.find(m => (m as { done?: boolean }).done) as { native: number; p0: number; ms: number };
    const a = end(await flowBench({ ...o, native: true })), b = end(await flowBench({ ...o, native: false }));
    return [a.native > 0 && a.p0 === b.p0, `native solves ${a.native}, p0 ${a.p0} / ${b.p0}, ${Math.round(a.ms)} / ${Math.round(b.ms)} ms`];
  });
  const names = files();
  if (names.length) {
    await check("ST-8 file from the command line opens", async () => {
      const stem = names[0].replace(/\.[^.]+$/, "");
      for (let i = 0; i < 240; i++) {
        const doc = document.getElementById("doc-name")?.textContent ?? "", stats = document.getElementById("st-stats")?.textContent ?? "";
        if (doc.includes(stem) && stats.trim()) return [true, `${doc}: ${stats}`];
        await wait(500);
      }
      return [false, `shown: ${document.getElementById("doc-name")?.textContent}`];
    });
    // the app's own reader (mobiuscad-import) read that file, not the page's WebAssembly one
    await check("ST-10 native reader", () => {
      const li = (window as { __mcLastImport?: { name: string; cached: boolean; native: boolean } }).__mcLastImport;
      if (!ni?.import) return [false, "no reader beside the app"];
      if (!li) return [false, "no file read"];
      if (li.cached) return [true, `${li.name} came from the disk cache (read before)`];
      return [li.native, `${li.name} read ${li.native ? "by the app's own reader" : "in the page (WebAssembly)"}`];
    });
  }
  await check("ST-9 start", () => [info.ms <= 10000, `${Math.round(info.ms)} ms to the page`]);
  const out = { version: __APP_VERSION__, os: info.os, arch: info.arch, ok: checks.every(c => c.ok), import: !!ni?.import, checks };
  await desktopCall("self_test_done", { json: JSON.stringify(out, null, 2) });
}
