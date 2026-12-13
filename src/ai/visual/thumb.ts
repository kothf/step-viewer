// Small pictures of a built part for the variant cards (AIV4): one hidden WebGL renderer for the page, an isometric view
// like the vault's thumbnails, read back as a PNG data URL.
import * as THREE from "three";
import type { PartData } from "../../topology";

export const THUMB_W = 192;
export const THUMB_H = 144;

let renderer: THREE.WebGLRenderer | null | undefined;

function rendererOf(): THREE.WebGLRenderer | null {
  if (renderer !== undefined) return renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(2);
    renderer.setSize(THUMB_W, THUMB_H, false);
  } catch { renderer = null; }
  return renderer;
}

/** The part from the front, right and above (the app's isometric), null when WebGL is not there. */
export function partThumb(data: PartData, color = 0x9aa4b2): string | null {
  const r = rendererOf();
  if (!r || !data.index.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(data.positions, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(data.normals, 3));
  g.setIndex(new THREE.BufferAttribute(data.index, 1));
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide });
  const lines = new THREE.LineBasicMaterial({ color: 0x2b3340 });
  const edges = new THREE.BufferGeometry();
  const segs = data.sharpSegs != null ? data.edgeSegs.subarray(0, data.sharpSegs) : data.edgeSegs;
  edges.setAttribute("position", new THREE.BufferAttribute(segs, 3));
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x667788, 2.2), new THREE.AmbientLight(0xffffff, 0.4));
  scene.add(new THREE.Mesh(g, mat), new THREE.LineSegments(edges, lines));
  const lo = new THREE.Vector3(...data.bboxMin), hi = new THREE.Vector3(...data.bboxMax);
  const c = lo.clone().add(hi).multiplyScalar(0.5), rad = hi.distanceTo(lo) / 2 || 1;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, rad / 100, rad * 100);
  const aspect = THUMB_W / THUMB_H, half = rad * 1.08;
  cam.left = -half * aspect; cam.right = half * aspect; cam.top = half; cam.bottom = -half;
  cam.up.set(0, 0, 1);
  cam.position.copy(c).add(new THREE.Vector3(1, -1, 1).normalize().multiplyScalar(rad * 4));
  cam.lookAt(c);
  cam.updateProjectionMatrix();
  const light = new THREE.DirectionalLight(0xffffff, 1.6);
  cam.add(light);
  scene.add(cam);
  try {
    r.setClearColor(0x000000, 0);
    r.render(scene, cam);
    return r.domElement.toDataURL("image/png");
  } catch { return null; } finally {
    g.dispose(); edges.dispose(); mat.dispose(); lines.dispose();
  }
}
