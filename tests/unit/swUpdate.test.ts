// The service worker's offline copy (scripts/sw-plugin.mjs): what a first visit and an update download.
import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error a plain script without types
import { worker } from "../../scripts/sw-plugin.mjs";

type Store = Map<string, { body: string }>;

/** Runs the worker's install in a stand-in for the browser; returns what it fetched and the copies it left. */
async function install(source: string, stores: Map<string, Store>, served: (url: string) => string | null) {
  const fetched: string[] = [];
  const handlers: Record<string, (e: { waitUntil(p: Promise<unknown>): void; data?: unknown }) => void> = {};
  const cacheOf = (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name)!;
    return {
      match: async (k: string) => { const r = m.get(k); return r ? { ok: true, body: r.body, json: async () => JSON.parse(r.body) } : undefined; },
      put: async (k: string, r: { body: string }) => { m.set(k, { body: r.body }); },
    };
  };
  const self = {
    registration: { scope: "https://x.test/app/" },
    addEventListener: (t: string, f: (e: never) => void) => { handlers[t] = f; },
    skipWaiting: async () => {},
    clients: { matchAll: async () => [], claim: async () => {} },
  };
  const caches = { open: async (n: string) => cacheOf(n), keys: async () => [...stores.keys()], match: async () => undefined, delete: async (n: string) => stores.delete(n) };
  const fetch = async (u: string, _init?: unknown) => { fetched.push(u); const b = served(u); return { ok: b !== null, status: b === null ? 404 : 200, body: b ?? "" }; };
  class Response { body: string; constructor(b: string) { this.body = b; } }
  new Function("self", "caches", "fetch", "Response", "Headers", "URL", source)(self, caches, fetch, Response, Headers, URL);
  let done: Promise<unknown> = Promise.resolve();
  handlers.install({ waitUntil: p => { done = p; } });
  await done;
  const kernel = async () => { let p: Promise<unknown> = Promise.resolve(); handlers.message({ data: "kernel", waitUntil: q => { p = q; } }); await p; };
  return { fetched, kernel };
}

const at = (u: string) => "https://x.test/app/" + u;
const FULL = "occt/opencascade.full.wasm";

test("first visit: every file by the address the page uses, the kernel only when the page asks", async () => {
  const stores = new Map<string, Store>();
  const files = ["assets/index-aaaa.js", "assets/font-bbbb.ttf", "index.html", "occt/occt-import-js.wasm"];
  const marks = { "index.html": "11111111", "occt/occt-import-js.wasm": "22222222", [FULL]: "33333333" };
  const r = await install(worker("mobiuscad-1.0.0-x", files, marks), stores, () => "data");
  assert.deepEqual(r.fetched.sort(), [at("assets/font-bbbb.ttf"), at("assets/index-aaaa.js"), at("index.html?v=11111111"), at("occt/occt-import-js.wasm?v=22222222")].sort());
  const c = stores.get("mobiuscad-1.0.0-x")!;
  for (const f of files) assert.ok(c.has(at(f)), f);
  assert.ok(!c.has(at(FULL)));
  assert.deepEqual(JSON.parse(c.get(at("__marks"))!.body), marks);
  await r.kernel();
  assert.equal(r.fetched.at(-1), at(FULL + "?v=33333333"));
  assert.ok(c.has(at(FULL)));
  const n = r.fetched.length;
  await r.kernel();
  assert.equal(r.fetched.length, n, "the kernel is kept: not asked for again");
});

test("update: only the files that changed are downloaded, the kernel comes from the copy before", async () => {
  const stores = new Map<string, Store>();
  const marks1 = { "index.html": "11111111", "occt/occt-import-js.wasm": "22222222", "credits.json": "44444444", [FULL]: "33333333" };
  const first = await install(worker("mobiuscad-1.0.0-x", ["assets/index-aaaa.js", "assets/font-bbbb.ttf", "index.html", "occt/occt-import-js.wasm", "credits.json"], marks1), stores, u => "v1 " + u);
  await first.kernel();
  // the next release: a new script, a changed credits file, the same font, import engine and kernel
  const marks2 = { ...marks1, "index.html": "55555555", "credits.json": "66666666" };
  const r = await install(worker("mobiuscad-1.0.1-y", ["assets/index-cccc.js", "assets/font-bbbb.ttf", "index.html", "occt/occt-import-js.wasm", "credits.json"], marks2), stores, u => "v2 " + u);
  assert.deepEqual(r.fetched.sort(), [at("assets/index-cccc.js"), at("credits.json?v=66666666"), at("index.html?v=55555555")].sort());
  const c = stores.get("mobiuscad-1.0.1-y")!;
  assert.equal(c.get(at("assets/font-bbbb.ttf"))!.body, "v1 " + at("assets/font-bbbb.ttf"));
  assert.equal(c.get(at(FULL))!.body, "v1 " + at(FULL + "?v=33333333"));
  assert.equal(c.get(at("credits.json"))!.body, "v2 " + at("credits.json?v=66666666"));
  await r.kernel();
  assert.equal(r.fetched.length, 3);
});

test("update with a new kernel, or from a copy that kept no hashes: asked for again", async () => {
  const stores = new Map<string, Store>();
  const old: Store = new Map([[at("occt/occt-import-js.wasm"), { body: "old" }], [at(FULL), { body: "old" }], [at("assets/font-bbbb.ttf"), { body: "old" }]]);
  stores.set("mobiuscad-0.9.0-w", old);
  const r = await install(worker("mobiuscad-1.0.0-x", ["assets/font-bbbb.ttf", "occt/occt-import-js.wasm"], { "occt/occt-import-js.wasm": "22222222", [FULL]: "33333333" }), stores, () => "new");
  assert.deepEqual(r.fetched, [at("occt/occt-import-js.wasm?v=22222222")]);
  const c = stores.get("mobiuscad-1.0.0-x")!;
  assert.equal(c.get(at("assets/font-bbbb.ttf"))!.body, "old");
  assert.ok(!c.has(at(FULL)));
  await r.kernel();
  assert.equal(c.get(at(FULL))!.body, "new");
});

test("a file that fails to download fails the install (the copy before stays in use)", async () => {
  const stores = new Map<string, Store>();
  await assert.rejects(install(worker("mobiuscad-1.0.0-x", ["assets/a-1.js", "assets/b-2.js"], {}), stores, u => (u.endsWith("b-2.js") ? null : "ok")));
});
