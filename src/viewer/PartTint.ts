import * as THREE from "three";
import type { Part, Viewer } from "./Viewer";

/**
 * The light on parts selected in a tree: a blue tint over the whole part, and a faint one where other parts cover it, so
 * a part inside a case is found too. The tints share the parts' geometry and are put back on their parts before every
 * picture, so they stay with a part that is dragged, exploded or played in a motion study, hide with it and are cut by
 * its section. They lie beside the parts in the scene, not in the model, so exports and thumbnails do not see them.
 */
export class PartTint {
  readonly group = new THREE.Group();
  private over = new THREE.MeshBasicMaterial({ color: 0x1c7ed6, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  private under = new THREE.MeshBasicMaterial({ color: 0x1c7ed6, transparent: true, opacity: 0.14, depthWrite: false, depthFunc: THREE.GreaterDepth });

  constructor(private viewer: Viewer) {
    viewer.scene.add(this.group);
    viewer.beforeDraw(() => this.follow());
  }

  /** Tints these parts and no others; `name` says what each stands for (the tree row). */
  show(parts: { part: Part; name: string }[]) {
    this.group.clear();
    for (const { part, name } of parts) for (const mat of [this.under, this.over]) {
      const m = new THREE.Mesh(part.mesh.geometry, mat);
      m.matrixAutoUpdate = false;
      m.renderOrder = 2200;
      m.raycast = () => {};
      m.userData.picked = name;
      m.userData.of = part;
      this.group.add(m);
    }
    this.viewer.invalidate();
  }

  clear() { if (this.group.children.length) this.show([]); }

  /** Draws a picture of the document without what is selected in it (the thumbnails). */
  without(draw: () => void) {
    this.group.visible = false;
    try { draw(); } finally { this.group.visible = true; }
  }

  private follow() {
    if (!this.group.children.length) return;
    this.over.clippingPlanes = this.under.clippingPlanes = this.viewer.clipPlanes;
    for (const m of this.group.children as THREE.Mesh[]) {
      const p = m.userData.of as Part;
      m.visible = !!p.group.parent && p.group.visible;
      if (!m.visible) continue;
      m.geometry = p.mesh.geometry;
      p.mesh.updateWorldMatrix(true, false);
      m.matrix.copy(p.mesh.matrixWorld);
      m.matrixWorldNeedsUpdate = true;
    }
  }
}
