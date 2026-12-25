// One visual language: the style sheets use the named sizes, roundings and colours of `:root` in src/style.css, so
// every window looks like the same program. A new value needs a name there, or one of the names that exist.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const sheets = (dir: string): string[] => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? sheets(p) : n.endsWith(".css") ? [p] : []; });
/** A sheet's rules without comments, addresses and the `:root` blocks that hold the tokens. */
const rules = (f: string) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/url\([^)]*\)/g, "").replace(/^:root(\[data-theme="dark"\])? \{[\s\S]*?^\}/gm, "").replace(/@font-face \{[^}]*\}/g, "");
const found = (re: RegExp, ok: (m: RegExpMatchArray) => boolean = () => false) => sheets("src").flatMap(f => [...rules(f).matchAll(re)].filter(m => !ok(m)).map(m => `${f}: ${m[0].trim().slice(0, 80)}`));

test("text sizes are the named ones (--fs-small, caption, body, subtitle, title)", () => {
  // signs drawn as text (a caret, a tick mark) may be smaller than any words
  assert.deepEqual(found(/font(?:-size)?:[^;{}]*?(?<![\w.\/-])([\d.]+)px/g, m => +m[1] < 9), []);
});
test("roundings are --r-s, --r-m and --r-l (or a bar's 1 to 2 px, a circle, a pill)", () => {
  assert.deepEqual(found(/border-radius:[^;}]*?(?<![\w.-])([\d.]+)px/g, m => +m[1] <= 2 || +m[1] >= 99), []);
});
test("colours have names", () => {
  assert.deepEqual(found(/(?<![\w-])#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})\b(?=[^{]*[;}])/gi, m => m[0].length === 9 || m[0].length === 5), []);
});
test("room around and between things keeps to one scale", () => {
  assert.deepEqual(found(/(?:padding|margin|gap)(?:-[a-z]+)*:[^;}]*?(?<![\w.])-?(5|7|9|11|13|14|15|18|22|26)px/g, m => /calc|var/.test(m[0])), []);
});
