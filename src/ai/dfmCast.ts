// Ray caster for the manufacturability audit (dfm.ts): a bounds tree over the part's own triangles, kept in their
// order (indirect), so a hit's triangle index is the PartData triangle the face table names.
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import type { PartData } from "../topology";
import type { Cast } from "./dfm";

export function castOf(d: PartData): Cast {
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array(d.positions), 3));
  geo.setIndex(new BufferAttribute(new Uint32Array(d.index), 1));
  const bvh = new MeshBVH(geo, { indirect: true } as never);
  const ray = new Ray(), o = new Vector3(), v = new Vector3();
  return (p, dir, far) => {
    ray.set(o.set(p[0], p[1], p[2]), v.set(dir[0], dir[1], dir[2]));
    const hit = bvh.raycastFirst(ray, DoubleSide, 0, far);
    return hit && hit.faceIndex != null ? { t: hit.distance, tri: hit.faceIndex } : null;
  };
}
