// AI11 Vault smart search (docs/FRS-ai.md AT-AI11-1..4): the rule reader, and the vault's search with its chips.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chipLabel, chipsFromJson, contextFrom, vaultPrompt, parseVaultQuery, queryOf, withoutChip, hasLoose, type QueryChip, type VaultContext } from "../../src/ai/vaultQuery";
import { hasWord, stem } from "../../src/pdm/words";
import { memDir, Vault } from "../../src/pdm/vault";
import { zip } from "../../src/model/zip";

const NOW = new Date(2026, 11, 16, 10); // Wednesday 16 December 2026
const STATES = ["Work in progress", "In review", "Released", "Change pending", "Obsolete"];
const FILES = [
  { kind: "part", state: "Released", card: { Material: "Aluminium 6061", Project: "Gearbox" } },
  { kind: "part", state: "Work in progress", card: { Material: "Steel", Project: "Gearbox" } },
  { kind: "assembly", state: "Work in progress", card: { Description: "A long description of the box, with many words in it" } },
  { kind: "drawing", state: "Released" },
];
const ctx = (o: Partial<VaultContext> = {}): VaultContext => ({
  ...contextFrom(FILES, {
    now: NOW, user: "Andrey", states: STATES, fields: ["Material", "Project", "Description"],
    alias: s => s === "Work in progress" ? ["Draft"] : s === "Material" ? ["Материал"] : [],
    valueAlias: (_f, v) => v === "Steel" ? ["Сталь"] : [],
  }), ...o,
});
const tr = (en: string, p: Record<string, string | number> = {}) => en.replace(/\{(\w+)\}/g, (_, k) => String(p[k]));
const labels = (text: string, c = ctx()) => parseVaultQuery(text, c).map(x => chipLabel(x, tr, s => s === "Work in progress" ? "Draft" : s, d => d));

test("words: stems and forms", () => {
  assert.equal(stem("assemblies"), "assembly");
  assert.equal(stem("детали"), stem("деталь"));
  assert.ok(hasWord("Aluminium 6061", "aluminium"));
  assert.ok(hasWord("Bracket.mcadprt", "brackets"));
  assert.ok(hasWord("Кронштейн", "кронштейны"));
  assert.ok(!hasWord("Plate", "bracket"));
});

test("context: card values most used first, long texts out", () => {
  const c = ctx();
  assert.deepEqual(c.values.map(v => `${v.field}=${v.value}`), ["Project=Gearbox", "Material=Aluminium 6061", "Material=Steel"]);
  assert.deepEqual(c.kinds.sort(), ["assembly", "drawing", "part"]);
  assert.deepEqual(c.stateAlias!["Work in progress"], ["Draft"]);
});

test("AT-AI11-1 reader: released aluminium parts", () => {
  assert.deepEqual(labels("released aluminium parts"), ["Released", "Material: aluminium", "Part"]);
  const q = queryOf(parseVaultQuery("released aluminium parts", ctx()));
  assert.deepEqual(q, { states: ["Released"], kinds: ["part"], fields: { Material: "aluminium" } });
  assert.deepEqual(labels("drafts"), ["Draft"]);
  assert.deepEqual(labels("material steel"), ["Material: steel"]);
});

test("AT-AI11-2 reader: uses, my, dates", () => {
  assert.deepEqual(labels("assemblies with bracket"), ["Assembly", "Uses: bracket"]);
  assert.deepEqual(labels("my drawings"), ["Checked out by me", "Drawing"]);
  assert.deepEqual(labels("checked out by Olga"), ["Checked out by Olga"]);
  assert.deepEqual(labels("checked out"), ["Checked out"]);
  assert.deepEqual(labels("changed today"), ["Changed today"]);
  assert.deepEqual(labels("last week"), ["Changed last week, 2026-12-07 to 2026-12-13"]);
  assert.deepEqual(labels("in november"), ["Changed 2026-11-01 to 2026-11-30"]);
  assert.deepEqual(labels("last 3 days"), ["Changed in the last 3 days"]);
  assert.deepEqual(labels("since 2026-12-01"), ["Changed since 2026-12-01"]);
  assert.deepEqual(labels("may parts"), ["“may”", "Part"]);
  assert.deepEqual(labels("rev B"), ["Revision B"]);
  assert.deepEqual(labels('drawings "M6 thread"'), ["Drawing", "Inside: “M6 thread”"]);
  const [d] = parseVaultQuery("yesterday", ctx());
  assert.equal(d.q.from, new Date(2026, 11, 15).toISOString());
  assert.equal(d.q.until, new Date(2026, 11, 16).toISOString());
});

test("AT-AI11-4 reader: Russian, and words it cannot place", () => {
  assert.deepEqual(labels("выпущенные детали из алюминия"), ["Released", "Part", "Material: алюминия"]);
  assert.deepEqual(queryOf(parseVaultQuery("выпущенные детали из алюминия", ctx())).fields, { Material: "aluminium" });
  assert.deepEqual(labels("мои чертежи за прошлую неделю".replace("прошлую неделю", "неделю")), ["Checked out by me", "Drawing", "Changed in the last 7 days"]);
  assert.deepEqual(labels("материал сталь"), ["Material: сталь"]);
  const loose = parseVaultQuery("the thing for the gearbox job", ctx({ values: [] }));
  assert.ok(hasLoose(loose));
  assert.deepEqual(loose.map(c => c.v), ["thing", "gearbox", "job"]);
});

const doc = (kind: string, refs: { path: string }[] = []) =>
  zip([{ name: "manifest.json", data: JSON.stringify({ format: "mobiuscad", schema: 1, kind, references: refs }) }, { name: "document.json", data: JSON.stringify({ kind, props: {}, features: [] }) }]);

async function vault() {
  const v = await Vault.create(memDir("S"), "S", "Andrey", "pc1");
  await v.add("Bracket.mcadprt", await doc("part"), "Added", { Material: "Aluminium 6061" }, { state: "Released" });
  await v.add("Plate.mcadprt", await doc("part"), "Added", { Material: "Steel" });
  await v.add("Box.mcadasm", await doc("assembly", [{ path: "Bracket.mcadprt" }]));
  const d = await v.add("Bracket.mcaddrw", await doc("drawing"));
  await v.checkOut(d.id);
  return v;
}
const names = async (v: Vault, chips: QueryChip[]) => (await v.search(queryOf(chips))).map(f => f.path).sort();
const vctx = async (v: Vault) => contextFrom(await v.files(), { now: new Date(), user: "Andrey", states: STATES, fields: ["Material", "Project"] });

test("AT-AI11-1/2/3 search: chips, taking one off, relaxing", async () => {
  const v = await vault(), c = await vctx(v);
  const chips = parseVaultQuery("released aluminium parts", c);
  assert.deepEqual(await names(v, chips), ["Bracket.mcadprt"]);
  for (const x of chips) assert.ok((await names(v, withoutChip(chips, x.key))).includes("Bracket.mcadprt"));
  assert.deepEqual(await names(v, parseVaultQuery("assemblies with bracket", c)), ["Box.mcadasm"]);
  assert.deepEqual(await names(v, parseVaultQuery("my drawings", c)), ["Bracket.mcaddrw"]);
  assert.equal((await names(v, parseVaultQuery("changed today", c))).length, 4);
  assert.deepEqual(await names(v, parseVaultQuery("bracket", c)), ["Bracket.mcaddrw", "Bracket.mcadprt"]);
  const none = parseVaultQuery("released steel parts", c);
  assert.deepEqual(await names(v, none), []);
  const st = none.find(x => x.t === "state")!, mat = none.find(x => x.t === "field")!;
  assert.deepEqual(await names(v, withoutChip(none, st.key)), ["Plate.mcadprt"]);
  assert.deepEqual(await names(v, withoutChip(none, mat.key)), ["Bracket.mcadprt"]);
  assert.deepEqual(await names(v, parseVaultQuery("выпущенные детали из алюминия", c)), ["Bracket.mcadprt"]);
});

test("AT-AI11-4 Ask the Assistant: prompt names, never file names or values; the answer checked", () => {
  const p = vaultPrompt(ctx());
  assert.match(p, /Today is 2026-12-16 \(Wednesday\)/);
  assert.match(p, /Card fields: Material \(shown as Материал\), Project, Description/);
  assert.match(p, /States: Work in progress \(shown as Draft\), In review, Released/);
  assert.doesNotMatch(p, /Aluminium|Steel|Gearbox|Bracket/);
  const a = chipsFromJson('Sure: {"fields":{"Project":"gearbox","Colour":"red"},"states":["released","Done"],"from":"2026-12-01","to":"2026-12-31","kinds":["part"]}', ctx());
  assert.deepEqual(a.chips.map(c => chipLabel(c, tr, s => s, d => d)), ["Part", "Released", "Changed 2026-12-01 to 2026-12-31", "Project: gearbox"]);
  assert.deepEqual(a.dropped, ["Done", "Colour"]);
  assert.deepEqual(queryOf(a.chips).fields, { Project: "gearbox" });
  assert.deepEqual(chipsFromJson("no idea", ctx()), { chips: [], dropped: ["answer"] });
  const shown = chipsFromJson('{"states":["Draft","Gold"],"fields":{"Материал":"steel"}}', ctx());
  assert.deepEqual(shown.chips.map(c => c.q), [{ states: ["Work in progress"] }, { fields: { Material: "steel" } }]);
  assert.deepEqual(shown.dropped, ["Gold"]);
});
