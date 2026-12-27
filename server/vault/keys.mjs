// Cloudflare's public keys for the cloud vault, for a vault that has no way out to the internet (see README, "Closed
// network"). This small process runs in a container of its own, reads one fixed address, and answers one path with the
// last good copy. It has no volume, no secrets, and nothing in a request changes what it does.
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

/** Only the fields a signature check needs, so nothing else passes through. */
export function cleanKeys(d) {
  const keys = (Array.isArray(d?.keys) ? d.keys : []).filter(k => k?.kty === "RSA" && [k.kid, k.n, k.e].every(x => typeof x === "string"));
  return { keys: keys.slice(0, 20).map(({ kty, kid, n, e }) => ({ kty, kid, n, e })) };
}

export function createKeys({ team, load, now = () => Date.now() }) {
  const read = load ?? (async () => {
    const r = await fetch(`${team}/cdn-cgi/access/certs`, { signal: AbortSignal.timeout(10_000), redirect: "error" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  });
  let body = null, tried = -Infinity, busy = null;
  /** Read again after a minute at the earliest: the vault itself asks only hourly, or for a key it has not seen. */
  const fresh = () => {
    if (now() - tried < 60e3) return busy;
    tried = now();
    return (busy = (async () => {
      try { const d = cleanKeys(await read()); if (d.keys.length) body = JSON.stringify(d); }
      catch (e) { console.log(`${new Date().toISOString()} Access keys: ${e.message}`); }
    })());
  };
  return async (req, res) => {
    if (req.method !== "GET" || req.url !== "/certs") { res.writeHead(404); res.end(); return; }
    await fresh();
    res.writeHead(body ? 200 : 503, { "content-type": "application/json" });
    res.end(body ?? "{}");
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const team = `https://${(process.env.ACCESS_TEAM ?? "").trim().replace(/^https:\/\//, "").replace(/\/+$/, "")}`;
  if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/i.test(team)) { console.log("settings: ACCESS_TEAM"); process.exit(1); }
  const server = createServer(createKeys({ team })).listen(8081);
  for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { server.close(); process.exit(0); });
}
