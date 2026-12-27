// A cloud vault server for the hands-on tests: the real server code (server/vault) in this process, with a stand-in
// for Cloudflare Access: a local key pair signs the same kind of token, for the person `as` names.
import { createSign, generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { accessCheck } from "../../server/vault/access.mjs";
import { createApp, Devices, devicesFile } from "../../server/vault/app.mjs";
import { Store } from "../../server/vault/store.mjs";

const TEAM = "https://team.cloudflareaccess.com", AUD = "a".repeat(64);
export async function cloudRig(limit = 5 * 1024 ** 3) {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const b = o => Buffer.from(JSON.stringify(o)).toString("base64url");
  const dir = mkdtempSync(join(tmpdir(), "mcv-h-"));
  const config = { people: new Map([["andrey@example.com", "Andrey"], ["olga@example.com", "Olga"]]), base: "/vault", data: dir, limit };
  const store = await new Store(dir, limit).open(), devices = await new Devices(devicesFile(config)).open();
  const app = createApp({ config, store, devices, access: accessCheck({ team: TEAM, aud: AUD, fetchKeys: async () => ({ keys: [{ ...publicKey.export({ format: "jwk" }), kid: "k" }] }) }) });
  const rig = { as: "andrey@example.com", down: false, store, devices, dir, port: 0, address: "" };
  const server = createServer((req, res) => {
    if (rig.down) { req.socket.destroy(); return; }
    if (req.url.startsWith("/vault/connect") && rig.as) {
      const t = Math.floor(Date.now() / 1000), h = b({ alg: "RS256", kid: "k" }), p = b({ iss: TEAM, aud: [AUD], email: rig.as, iat: t, exp: t + 600 });
      req.headers["cf-access-jwt-assertion"] = `${h}.${p}.${createSign("RSA-SHA256").update(`${h}.${p}`).sign(privateKey).toString("base64url")}`;
    }
    void app(req, res);
  });
  await new Promise(r => server.listen(Number(process.env.CLOUD_PORT || 0), "127.0.0.1", r));
  server.unref();
  rig.port = server.address().port;
  // CLOUD_ADDRESS: a web server in front of it (the site's nginx.conf), as in real use.
  rig.address = process.env.CLOUD_ADDRESS || `http://127.0.0.1:${rig.port}`;
  process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
  return rig;
}

/** Signs a page in the way a person does: the menu, the address, the sign-in page in a new tab, Allow. */
export async function signIn(pg, rig, email = "andrey@example.com") {
  rig.as = email;
  await pg.click("#vault-btn");
  await pg.click('#vault-menu [data-v="connect-cloud"]');
  await pg.fill("#cl-url", rig.address);
  await pg.keyboard.press("Enter");
  await pg.waitForSelector(".cl-open");
  const [page] = await Promise.all([pg.context().waitForEvent("page"), pg.click(".cl-open")]);
  await Promise.all([page.waitForResponse(r => r.request().method() === "POST"), page.click('button[value="allow"]')]);
  await page.close();
  await pg.waitForFunction(() => !document.querySelector("dialog[open] .cl-code"), null, { timeout: 15000 });
}

/** With HT_CLOUD=1 the older vault scripts, written for vaults in the browser, work on cloud vaults: the same steps, the cloud's own controls. */
const MAP = [['[data-v="new-ws"]', '[data-v="new-cloud"]'], ['data-v="ws:', 'data-v="cloud:'], ["#v-name", "#cl-name"], ['#vault-panel [data-a="new-ws"]', '#vault-dlg button[value="ok"]'], ['[data-a="new-ws"]', '#vault-dlg button[value="ok"]'], ["[data-openws", "[data-opencloud"]];
const swap = s => { if (typeof s !== "string") return s; for (const [a, b] of MAP) s = s.replaceAll(a, b); return s; };
export function onCloud(pg) {
  for (const k of ["click", "fill", "waitForSelector", "isVisible", "$", "$$", "$eval", "$$eval", "locator", "inputValue", "focus", "press", "textContent", "getAttribute"]) { const f = pg[k].bind(pg); pg[k] = (s, ...a) => f(swap(s), ...a); }
}
