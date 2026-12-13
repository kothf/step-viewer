// `ScriptHost.buildAsm` for node tests: parts built by a Modeller, interference by the Assembler, as the page does.
import { Modeller } from "../../src/kernel/model";
import { Assembler } from "../../src/kernel/assembly";
import { analyzeMesh } from "../../src/topology";
import type { AsmDoc } from "../../src/asm/types";
import type { PartDoc } from "../../src/model/types";
import { buildAsm, type AsmBuilt } from "../../src/script/asmBuild";
import { occ } from "./occ";

let modeller: Modeller | null = null;
let assembler: Assembler | null = null;

export async function buildAsmNode(doc: AsmDoc, o: { interference: boolean; touch: boolean }): Promise<AsmBuilt> {
  const oc = await occ();
  modeller ??= new Modeller(oc);
  return buildAsm({
    async part(d: PartDoc) {
      const r = modeller!.evaluate(d);
      const data = r.body ? analyzeMesh(modeller!.mesh(r.body, d.name, [0.7, 0.7, 0.7]) as never) : null;
      return { data, names: r.body?.names ?? [], props: r.body ? modeller!.props(r.body) : null };
    },
    async interference(flat: AsmDoc, touch: boolean) {
      assembler ??= new Assembler(oc);
      const { placed } = assembler.evaluate(flat, 1);
      return assembler.interference(placed.filter(p => !flat.components.find(c => c.id === p.id)?.hidden), touch);
    },
  }, doc, o);
}
