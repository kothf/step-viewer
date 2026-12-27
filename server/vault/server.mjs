import { createServer } from "node:http";
import { accessCheck } from "./access.mjs";
import { createApp, Devices, devicesFile, loadConfig } from "./app.mjs";
import { Store } from "./store.mjs";

const log = msg => console.log(`${new Date().toISOString()} ${msg}`);
const { config, problems } = loadConfig();
if (problems.length) { for (const p of problems) log(`settings: ${p}`); process.exit(1); }

const store = await new Store(config.data, config.limit, log).open();
const devices = await new Devices(devicesFile(config)).open();
const server = createServer(createApp({ config, store, devices, access: accessCheck(config), log }));
server.requestTimeout = 300_000;
server.headersTimeout = 15_000;
server.listen(config.port, () => log(`cloud vault on :${config.port}, ${store.vaults.size} vaults, ${(store.used / 1024 ** 3).toFixed(2)} of ${(config.limit / 1024 ** 3).toFixed(2)} GB used`));
setInterval(() => void store.serial(() => store.emptyOld()).catch(e => log(`deleted vaults: ${e.message}`)), 6 * 3600e3).unref();
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { server.close(); void store.close().then(() => devices.save()).finally(() => process.exit(0)); });
