// Accuracy and verification Help topic (1.881.0, FRS-verification FR-VER-004/005). Real clicks and keys on the packaged app.
// AV-1 search "CalculiX" finds the topic and a click opens it; AV-2 it names the drag limit and links the verification
// manual out of the app; AV-3 a "How this was checked" link in a results note opens the topic (the note is put on the
// page as the wind tunnel's turbulent results write it, since a turbulent tunnel solve takes minutes); AV-4 Russian.
import { open, snap, check, finish } from "./lib.mjs";

const { browser, pg } = await open("accuracy");
const ready = () => pg.waitForSelector("#help #help-q", { timeout: 15000 });

await pg.keyboard.press("F1");
await ready();
await pg.fill("#help-q", "CalculiX");
await pg.waitForTimeout(300);
const hit = await pg.$('#help-found [data-go="accuracy"]');
if (hit) await hit.click();
await pg.waitForTimeout(200);
const p1 = await pg.evaluate(() => document.querySelector("#help article.hp-page")?.id ?? null);
check("AV-1", !!hit && p1 === "hp-accuracy", "search for CalculiX finds Accuracy and verification and opens it", { hit: !!hit, p1 }, await snap(pg, "found"));

const p2 = await pg.evaluate(() => {
  const a = document.querySelector("#hp-accuracy a[target=_blank]");
  return { text: document.querySelector("#hp-accuracy")?.textContent ?? "", href: a?.getAttribute("href"), rel: a?.getAttribute("rel") };
});
check("AV-2", /15 to 50 %/.test(p2.text) && /separate or slide/.test(p2.text) && /verification-manual\.md$/.test(p2.href ?? "") && p2.rel === "noopener",
  "the page gives the drag limit, the contact limit and links the verification manual", { href: p2.href });
await pg.keyboard.press("Escape");
await pg.waitForTimeout(200);

await pg.evaluate(() => {
  const p = document.createElement("p");
  p.className = "sim-note muted"; p.id = "av-note";
  p.innerHTML = 'Streamlined shapes at this grid: drag 15 to 50 % high. <button type="button" class="sim-helplink" data-help-topic="accuracy">How this was checked</button>';
  p.style.cssText = "position:fixed;left:20px;bottom:60px;z-index:5;background:#fff";
  document.body.append(p);
});
await pg.click("#av-note .sim-helplink");
await ready();
await pg.waitForTimeout(200);
const p3 = await pg.evaluate(() => ({ id: document.querySelector("#help article.hp-page")?.id, open: document.querySelector("#help").open }));
check("AV-3", p3.open && p3.id === "hp-accuracy", "the note's link opens the topic", p3, await snap(pg, "from-note"));
await pg.keyboard.press("Escape");

await pg.goto(pg.url().replace(/\?.*$/, "") + "?debug&lang=ru");
await pg.waitForFunction(() => window.__sv);
await pg.keyboard.press("F1");
await ready();
await pg.fill("#help-q", "погрешность");
await pg.waitForTimeout(300);
const ru = await pg.$('#help-found [data-go="accuracy"]');
if (ru) await ru.click();
await pg.waitForTimeout(200);
const p4 = await pg.evaluate(() => ({ h: document.querySelector("#hp-accuracy h2")?.textContent, t: document.querySelector("#hp-accuracy")?.textContent ?? "" }));
check("AV-4", !!ru && p4.h === "Точность и проверка" && /руководстве по проверке/.test(p4.t), "Russian: found by «погрешность», title and text in Russian", { h: p4.h }, await snap(pg, "ru"));

await finish(browser, pg);
