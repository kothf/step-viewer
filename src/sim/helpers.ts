// Helper threads of an analysis worker (FR-SARC-005), shared by the structural/thermal worker and the flow worker.
import CholWorker from "./chol.worker?worker";
import { canShare, setHelpers } from "./threads";

/**
 * Starts the helper threads (`n` threads in all, the caller among them) and resolves once they have reported in.
 * They need shared memory, which a page has only when it is cross-origin isolated; without it the solver runs on
 * the calling thread alone.
 */
export function startHelpers(n: number): Promise<void> {
  if (!canShare() || !(self as unknown as { crossOriginIsolated?: boolean }).crossOriginIsolated) return Promise.resolve();
  try {
    const list = Array.from({ length: Math.max(0, Math.min(16, n) - 1) }, () => new CholWorker());
    // each helper gets its jobs on a port of its own (see chol.worker.ts)
    setHelpers(list.map(w => {
      const ch = new MessageChannel();
      w.postMessage({ port: ch.port2 }, [ch.port2]);
      return { postMessage: (m: unknown) => ch.port1.postMessage(m), terminate: () => { ch.port1.close(); w.terminate(); } };
    }));
    // A helper made just before this thread starts a long solve would not start until the solve ends (a worker's
    // own workers are started through its event loop), so a solve waits for them to report in, 3 s at most.
    const up = Promise.all(list.map(w => new Promise<void>(res => { w.onmessage = () => res(); w.onerror = () => res(); })));
    return Promise.race([up, new Promise<void>(res => setTimeout(res, 3000))]).then(() => {});
  } catch { setHelpers([]); return Promise.resolve(); }
}
