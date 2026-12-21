// Shared steps of the references stress tests (refStress.test.ts, refAsm.test.ts): parts built from the fixture
// macros (tests/fixtures/refs/parts.mjs) and edited the way the app does.
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh } from "../../src/topology";
import type { PartDoc } from "../../src/model/types";
import { buildInfo } from "../../src/script/buildInfo";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import { applyRefFixes } from "../../src/model/refFix";
import { refreshExprs } from "../../src/model/params";
import { occ } from "./occ";
// @ts-expect-error plain module
import { code } from "../fixtures/refs/parts.mjs";

let modeller: Modeller | null = null;
export const kernel = async () => (modeller ??= new Modeller(await occ()));
export const host: ScriptHost = {
  async build(doc: PartDoc) {
    const m = await kernel();
    const r = m.evaluate(doc);
    const data = r.body ? analyzeMesh(m.mesh(r.body, doc.name, [0.7, 0.7, 0.7]) as never) : null;
    return buildInfo(doc, { statuses: r.statuses, data, faceNames: r.body?.names ?? [], props: r.body ? m.props(r.body) : null });
  },
};

export type Got = { doc: PartDoc; volume: number; bad: string[] };
const failed = (doc: PartDoc, st: { id: string; ok: boolean; code?: string; message?: string }[]) =>
  st.filter(s => !s.ok).map(s => `${doc.features.find(f => f.id === s.id)?.name ?? s.id}: ${s.code} ${s.message ?? ""}`);

/** What the app does after a change: rebuild, put the found references back, rebuild once more. */
export async function appBuild(doc: PartDoc): Promise<Got> {
  const m = await kernel();
  let d: PartDoc = JSON.parse(JSON.stringify(doc));
  let r = m.evaluate(d) as any;
  for (let k = 0; k < 2 && r.refs && Object.keys(r.refs).length; k++) {
    d = { ...d, features: d.features.map(f => (r.refs[f.id] ? applyRefFixes(f, r.refs[f.id]) : f)) } as PartDoc;
    r = m.evaluate(d);
  }
  return { doc: d, volume: r.body ? (m as any).volume(r.body.shape) : 0, bad: failed(d, r.statuses ?? []) };
}

export async function fromMacro(template: string, name: string, vals: Record<string, number>) {
  const r = await runMacro(code(template, name, vals), null, host, () => {});
  assert.ok(r.ok && r.doc, `${name}: ${r.error} (line ${r.line})`);
  const v = JSON.parse(r.value!);
  return { doc: r.doc!, macro: v as { ok: boolean; volume: number; errors: unknown[] } };
}

/** The first feature after which the two parts' volumes differ (same feature ids in both). */
export async function firstOff(a: PartDoc, b: PartDoc) {
  const m = await kernel();
  const vol = (d: PartDoc, n: number) => { const r = m.evaluate({ ...d, features: d.features.slice(0, n) }); return r.body ? (m as any).volume(r.body.shape) as number : 0; };
  for (let i = 1; i <= a.features.length; i++) {
    const va = vol(a, i), vb = vol(b, i);
    if (Math.abs(va - vb) > 1e-6 * Math.max(1, Math.abs(vb))) {
      if (process.env.REF_DUMP) console.log(JSON.stringify(a.features[i - 1]), "\n", JSON.stringify(b.features[i - 1]), "\n", JSON.stringify(a.features[i - 2]), "\n", JSON.stringify(b.features[i - 2]));
      return `${a.features[i - 1].name} (${va.toFixed(3)} vs ${vb.toFixed(3)})`;
    }
  }
  return "none";
}

export function setVar(doc: PartDoc, name: string, v: number): PartDoc {
  const d: PartDoc = JSON.parse(JSON.stringify(doc));
  const x = (d as any).vars.find((q: any) => q.name === name);
  x.expr = `${v} mm`;
  refreshExprs(d);
  return d;
}

/**
 * Every sketch drawn again: each curve gets a new id, as when a user deletes a sketch's lines and draws them
 * again (the topological naming problem of other CAD apps). Faces named after the old curves are gone, so every
 * later feature must find its faces and edges again by place; the part must come out the same.
 */
export function redrawn(doc: PartDoc): PartDoc {
  const d: PartDoc = JSON.parse(JSON.stringify(doc));
  const map = new Map<string, Map<string, string>>();
  for (const f of d.features as any[]) {
    if (f.type !== "sketch") continue;
    const m = new Map<string, string>();
    for (const e of f.ents) m.set(e.id, `${e.id}r`);
    const re = (x: string) => m.get(x) ?? x;
    for (const e of f.ents) {
      e.id = re(e.id);
      for (const k of ["a", "b", "c", "p0", "p1", "along"]) if (typeof e[k] === "string") e[k] = re(e[k]);
      if (Array.isArray(e.pts)) e.pts = e.pts.map((p: unknown) => (typeof p === "string" ? re(p) : p));
    }
    for (const r of f.rels ?? []) r.e = r.e.map(re);
    for (const x of f.dims ?? []) x.e = x.e.map(re);
    map.set(f.id, m);
  }
  // What other features name by curve id is picked again by the user after a redraw.
  for (const f of d.features as any[]) {
    const m = map.get(f.sketch);
    if (m && typeof f.axis === "string" && m.has(f.axis)) f.axis = m.get(f.axis);
    const sk = f.axisRef?.sk;
    if (sk && map.get(sk.sketch)?.has(sk.ent)) sk.ent = map.get(sk.sketch)!.get(sk.ent);
  }
  return d;
}

