// What a script's build() gives (FR-SC-030), made from the kernel's rebuild result. Pure.
import type { PartDoc, V3, FeatureStatus, BodyProps } from "../model/types";
import type { PartData } from "../topology";
import type { BuildInfo, Inertia } from "./api";
import { inertiaOf, principal, type Sym } from "../tools/inertia";

export interface RebuildLike {
  statuses: FeatureStatus[];
  data: PartData | null;
  faceNames: string[];
  props: BodyProps | null;
}

const r6 = (v: number) => +v.toPrecision(12);
const v3 = (v: V3 | undefined): V3 | undefined => (v ? [r6(v[0]), r6(v[1]), r6(v[2])] : undefined);

/** The exact surface kind when the kernel matched the face, else the mesh's guess. */
function kindOf(surface: string | undefined, type: string): string {
  if (surface === "freeform") return "other";
  return surface ?? type;
}

/** The name of the feature that made a face: its name starts with the feature's id (FR-SC-112). */
export function ownerName(doc: PartDoc, face: string): string | null {
  const id = face.split(":")[0];
  return doc.features.find(f => f.id === id)?.name ?? null;
}

export function buildInfo(doc: PartDoc, r: RebuildLike): BuildInfo {
  const byId = new Map(doc.features.map(f => [f.id, f.name]));
  const errors = r.statuses.filter(s => !s.ok).map(s => ({ feature: byId.get(s.id) ?? s.id, message: s.message ?? s.code ?? "failed" }));
  const p = r.props;
  const volume = p?.volume ?? 0;
  const rho = doc.massOverride?.mass != null ? null : doc.material?.density;
  const mass = doc.massOverride?.mass != null ? doc.massOverride.mass : rho != null ? volume * rho * 1e-6 : null;
  const name = (i: number) => r.faceNames[i] ?? "";
  const d = r.data;
  // Covariance for unit density (mm⁵) × g/mm³ = g·mm², ÷ 1000 = kg·mm². An overridden mass scales it.
  const k = doc.massOverride?.mass != null ? (volume > 0 ? doc.massOverride.mass / volume : null) : doc.material?.density != null ? doc.material.density * 1e-6 : null;
  let inertia: Inertia | null = null;
  if (d?.inertia && k != null && volume > 0) {
    const cov = d.inertia.map(v => v * k) as unknown as Sym;
    const at = inertiaOf(cov), pr = principal(cov);
    inertia = {
      atCom: { xx: r6(at.xx), yy: r6(at.yy), zz: r6(at.zz), xy: r6(at.xy), yz: r6(at.yz), zx: r6(at.zx) },
      principal: v3(pr.moments)!,
      axes: pr.axes.map(a => v3(a)!) as [V3, V3, V3],
    };
  }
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
      name: name(i), kind: kindOf(f.surface, f.type), feature: ownerName(doc, name(i)), area: r6(f.area),
      point: v3(f.center)!,
      ...(f.normal ? { normal: v3(f.normal) } : {}),
      ...(f.axis && f.type !== "plane" ? { axis: v3(f.axis) } : {}),
      ...(f.radius != null ? { radius: r6(f.radius) } : {}),
    })),
    inertia,
    edges: (d?.edges ?? []).map(e => ({
      faces: [name(e.faces[0]), name(e.faces[1])] as [string, string], kind: e.type, length: r6(e.length),
      ...(e.radius != null ? { radius: r6(e.radius) } : {}),
    })),
  };
}
