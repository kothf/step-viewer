// Who is signed in: Cloudflare Access puts a signed token on every request it lets through. The signature, the
// team, the application and the times are checked here, so a request that did not come through Access is refused
// (https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/).
import { createPublicKey, verify } from "node:crypto";
import { readFile } from "node:fs/promises";

const part = s => JSON.parse(Buffer.from(s, "base64url").toString("utf8"));

/** `team` = https://<team>.cloudflareaccess.com, `aud` = the application's Audience tag, `keysFile` = a copy of
 *  Cloudflare's keys that somebody else keeps fresh, for a server that cannot reach the internet itself. */
export function accessCheck({ team, aud, keysFile, fetchKeys, now = () => Date.now() }) {
  const load = fetchKeys ?? (async () => {
    if (keysFile) return JSON.parse(await readFile(keysFile, "utf8"));
    const r = await fetch(`${team}/cdn-cgi/access/certs`, { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error(`Access keys: HTTP ${r.status}`);
    return r.json();
  });
  let keys = new Map(), at = -Infinity;
  const refresh = async () => { at = now(); const d = await load(); keys = new Map((d.keys ?? []).map(k => [k.kid, createPublicKey({ key: k, format: "jwk" })])); };
  /** The e-mail address of the person signed in, or null. */
  return async token => {
    if (typeof token !== "string") return null;
    try {
      const [h, p, s, more] = token.split(".");
      if (!s || more !== undefined) return null;
      const head = part(h), claims = part(p);
      if (head.alg !== "RS256" || typeof head.kid !== "string") return null;
      // Keys change every few weeks: read again hourly, and for a key not seen before (at most every 30 s).
      const age = now() - at;
      if (age > 3600e3 || (!keys.has(head.kid) && age > 30e3)) await refresh();
      const key = keys.get(head.kid);
      if (!key || !verify("RSA-SHA256", Buffer.from(`${h}.${p}`), key, Buffer.from(s, "base64url"))) return null;
      const t = now() / 1000, auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
      if (claims.iss !== team || !auds.includes(aud)) return null;
      if (!(claims.exp > t - 30) || (claims.nbf ?? claims.iat ?? 0) > t + 60) return null;
      return typeof claims.email === "string" && claims.email.includes("@") ? claims.email.toLowerCase() : null;
    } catch { return null; }
  };
}
