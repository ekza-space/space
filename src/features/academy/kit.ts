import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
export type XYZ = [number, number, number];
export const up = new T.Vector3(0, 1, 0);
export const vec = (a: XYZ) => new T.Vector3(...a);
export function canvasMap(width: number, height: number) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const texture = new T.CanvasTexture(c);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
export function dispose(root: T.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof T.Mesh || obj instanceof T.Points || obj instanceof T.Sprite) {
      if (!(obj instanceof T.Sprite)) obj.geometry.dispose();
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of materials) {
        m.map?.dispose();
        m.dispose();
      }
    }
  });
}
export function seed(initial: number) {
  let x = initial;
  return () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296;
}
// Static pieces share a draw call per material. Coordinates are in metres.
export class Kit {
  group = new T.Group();
  private batches = [[], [], []] as T.BufferGeometry[][];
  add(g: T.BufferGeometry, color: string, pos: XYZ, rot?: XYZ, style = 0) {
    if (rot) g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)));
    g.translate(...pos);
    if (g.index) {
      const base = g;
      g = g.toNonIndexed();
      base.dispose();
    }
    const c = new T.Color(color),
      attr = g.getAttribute("position");
    const shades = new Float32Array(attr.count * 3);
    for (let i = 0; i < attr.count; i++) c.toArray(shades, i * 3);
    g.setAttribute("color", new T.BufferAttribute(shades, 3));
    g.deleteAttribute("uv");
    if (style === 0) g.computeVertexNormals();
    this.batches[style].push(g);
  }
  box(pos: XYZ, size: XYZ, color: string, rot?: XYZ, style = 0) {
    this.add(new T.BoxGeometry(...size), color, pos, rot, style);
  }
  ball(pos: XYZ, size: XYZ, color: string, d = 1, style = 0, rot?: XYZ) {
    this.add(new T.IcosahedronGeometry(1, d).scale(...size), color, pos, rot, style);
  }
  cyl(pos: XYZ, r: number, h: number, color: string, base = r, n = 16, style = 0, rot?: XYZ) {
    this.add(new T.CylinderGeometry(r, base, h, n), color, pos, rot, style);
  }
  bar(a: XYZ, b: XYZ, r: number, color: string, base = r, n = 10, style = 0) {
    const from = vec(a),
      to = vec(b),
      v = to.clone().sub(from);
    const g = new T.CylinderGeometry(r, base, v.length(), n);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, v.normalize()));
    this.add(g, color, from.lerp(to, 0.5).toArray(), undefined, style);
  }
  ring(pos: XYZ, r: number, width: number, color: string, rot: XYZ = [0, 0, 0], style = 1) {
    this.add(new T.TorusGeometry(r, width, 6, 56), color, pos, rot, style);
  }
  finish() {
    this.batches.forEach((batch, i) => {
      if (!batch.length) return;
      const geometry = mergeGeometries(batch);
      batch.forEach((g) => g.dispose());
      batch.length = 0;
      const mat =
        i === 2
          ? new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
          : new T.MeshStandardMaterial({
              vertexColors: true,
              metalness: i === 1 ? 0.44 : 0.03,
              roughness: i === 1 ? 0.31 : 0.79,
            });
      const mesh = new T.Mesh(geometry, mat);
      mesh.castShadow = i !== 2;
      mesh.receiveShadow = i !== 2;
      this.group.add(mesh);
    });
    return this.group;
  }
}
export function halo(
  root: T.Object3D,
  pos: XYZ,
  w: number,
  h: number,
  color: string,
  opacity: number,
  shadow = false,
) {
  const map = canvasMap(64, 64),
    ctx = map.image.getContext("2d")!;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "#fff");
  grad.addColorStop(0.3, "#ffffff85");
  grad.addColorStop(1, "#ffffff00");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const props = { map, color, transparent: true, opacity, depthWrite: false, toneMapped: false };
  const item = shadow
    ? new T.Mesh(new T.PlaneGeometry(), new T.MeshBasicMaterial(props))
    : new T.Sprite(new T.SpriteMaterial({ ...props, blending: T.AdditiveBlending }));
  if (shadow) item.rotation.x = -Math.PI / 2;
  item.position.set(...pos);
  item.scale.set(w, h, 1);
  root.add(item);
}
