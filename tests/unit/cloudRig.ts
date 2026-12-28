// A cloud vault server (server/vault) inside the test process, and `cloudMem`, a directory of it that can stand in
// for `memDir`: with UNIT_CLOUD=1 every vault test runs on the cloud vault too (scripts/unit.mjs).
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp, Devices, devicesFile } from "../../server/vault/app.mjs";
import { Store } from "../../server/vault/store.mjs";
import { Cloud } from "../../src/pdm/cloud";
import type { VDir } from "../../src/pdm/vault";

const mem = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage ??= { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };

export async function cloudServer(limit = 5 * 1024 ** 3) {
  const dir = mkdtempSync(join(tmpdir(), "mcv-u-"));
  const config = { people: new Map([["a@example.com", "Andrey"], ["b@example.com", "Boris"]]), base: "/vault", data: dir, limit };
  const store = await new Store(dir, limit).open(), devices = await new Devices(devicesFile(config)).open();
  const server: Server = createServer(createApp({ config, store, devices, access: async () => null }));
  await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
  server.unref();
  process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/vault`;
  /** One device of `email`, signed in. */
  const device = async (email = "a@example.com") => {
    const c = new Cloud();
    Object.assign(c, { url, state: "ok", key: await devices.add(email, "test") });
    return c;
  };
  return { url, store, devices, server, device };
}

let rig: Awaited<ReturnType<typeof cloudServer>> | null = null, one: Cloud | null = null, n = 0;
if (process.env.UNIT_CLOUD) { rig = await cloudServer(); one = await rig.device(); }
/** `memDir` on the cloud: a new cloud vault, made with its first use. */
export function cloudMem(name = "vault"): VDir {
  const real = `${name.replace(/[\\/:*?"<>|]/g, "_")} ${++n}`;
  let made: Promise<unknown> | null = null;
  const d = one!.dir(real), first = <A extends unknown[], R>(f: (...a: A) => Promise<R>) => async (...a: A) => { await (made ??= rig!.store.create(real)); return f(...a); };
  return { name, dir: first(d.dir), read: first(d.read), write: first(d.write), list: first(d.list), remove: first(d.remove), stat: first(d.stat!), clock: d.clock, mark: first(d.mark!), claim: first(d.claim!) };
}
