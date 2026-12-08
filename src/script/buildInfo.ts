// What a script's build() gives (FR-SC-030), made from the kernel's rebuild result. Pure.
import type { PartDoc, V3, FeatureStatus, BodyProps } from "../model/types";
import type { PartData } from "../topology";
import type { BuildInfo } from "./api";

export interface RebuildLike {
  statuses: FeatureStatus[];
  data: PartData | null;
  faceNames: string[];
  props: BodyProps | null;
}

const r6 = (v: number) => +v.toPrecision(12);
const v3 = (v: V3 | undefined): V3 | undefined => (v ? [r6(v[0]), r6(v[1]), r6(v[2])] : undefined);

export function buildInfo(doc: PartDoc, r: RebuildLike): BuildInfo {
  const byId = new Map(doc.features.map(f => [f.id, f.name]));
  const errors = r.statuses.filter(s => !s.ok).map(s => ({ feature: byId.get(s.id) ?? s.id, message: s.message ?? s.code ?? "failed" }));
  const p = r.props;
  const volume = p?.volume ?? 0;
  const rho = doc.massOverride?.mass != null ? null : doc.material?.density;
  const mass = doc.massOverride?.mass != null ? doc.massOverride.mass : rho != null ? volume * rho * 1e-6 : null;
  const name = (i: number) => r.faceNames[i] ?? "";
  const d = r.data;
  return {
    ok: !errors.length,
    errors,
    volume: r6(volume),
    area: r6(p?.area ?? 0),
    mass: mass == null ? null : r6(mass),
    com: p && volume > 0 ? v3(p.com)! : null,
    box: p?.box ? { min: v3(p.box[0])!, max: v3(p.box[1])! } : null,
    bodies: p?.bodies ?? (volume > 0 ? 1 : 0),
    faces: (d?.faces ?? []).map((f, i) => ({
      name: name(i), kind: f.type, area: r6(f.area),
      ...(f.normal ? { normal: v3(f.normal) } : {}),
      ...(f.radius != null ? { radius: r6(f.radius) } : {}),
    })),
    edges: (d?.edges ?? []).map(e => ({
      faces: [name(e.faces[0]), name(e.faces[1])] as [string, string], kind: e.type, length: r6(e.length),
      ...(e.radius != null ? { radius: r6(e.radius) } : {}),
    })),
  };
}
