import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const half = Math.PI / 2;
export type V = [number, number, number];
export function random(seed = 927) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const surface = document.createElement("canvas");
  surface.width = w;
  surface.height = h;
  draw(surface.getContext("2d")!);
  const texture = new T.CanvasTexture(surface);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  return texture;
}

export function patina(asphalt = false) {
  return canvas(512, 512, (c) => {
    const rand = random(17),
      im = c.createImageData(512, 512);
    for (let i = 0; i < im.data.length; i += 4) {
      const n = asphalt ? 107 + rand() * 111 : 203 + rand() * 52;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = n;
      im.data[i + 3] = 255;
    }
    c.putImageData(im, 0, 0);
    for (let i = 0; i < 420; i++) {
      const x = rand() * 512,
        y = rand() * 512,
        r = 2 + rand() * 103;
      const cloud = c.createRadialGradient(x, y, 0, x, y, r);
      cloud.addColorStop(0, i % 2 ? "#2724271a" : "#f0dcb229");
      cloud.addColorStop(1, "#63514400");
      c.fillStyle = cloud;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    if (!asphalt) {
      for (let i = 0; i < 370; i++) {
        const x = rand() * 512;
        c.fillStyle = i % 3 ? "#29181216" : "#6f352f12";
        c.fillRect(x, 0, rand() * 8, 5 + rand() ** 3 * 450);
        c.fillRect(x, 512, 1 + rand() * 10, -(rand() ** 4) * 200);
      }
      for (let i = 0; i < 512; i += 2) {
        c.fillStyle = "#34211b40";
        c.fillRect(i, 0, 3, rand() ** 4 * 11);
        c.fillRect(i, 512, 3, -(rand() ** 4) * 26);
      }
    }
  });
}

// Additive billboards for light scatter. Depth-tested against the actual cargo.
export function haze() {
  const map = canvas(128, 128, (c) => {
    const gradient = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [radius, opacity] of [
      [0, 0.88],
      [0.16, 0.54],
      [0.38, 0.21],
      [0.7, 0.053],
      [1, 0],
    ])
      gradient.addColorStop(radius, "rgba(255,255,255," + opacity + ")");
    c.fillStyle = gradient;
    c.fillRect(0, 0, 128, 128);
  });
  return (x: number, y: number, z: number, w: number, h: number, opacity: number) => {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({
        map,
        color: 0xffa349,
        depthWrite: false,
        toneMapped: false,
        blending: T.AdditiveBlending,
        opacity,
        fog: false,
      }),
    );
    sprite.position.set(x, y, z);
    sprite.scale.set(w, h, 1);
    return sprite;
  };
}

export class Kit {
  private parts: T.BufferGeometry[] = [];
  private add(
    geometry: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const count = g.getAttribute("position").count;
    const tint = new T.Color(color),
      attr = new Float32Array(count * 3);
    for (let j = 0; j < count; j++) tint.toArray(attr, j * 3);
    g.setAttribute("color", new T.BufferAttribute(attr, 3));
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    this.parts.push(g);
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    rx = 0,
    ry = 0,
    rz = 0,
    bevel = 0,
  ) {
    this.add(
      bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) : new T.BoxGeometry(w, h, d),
      color,
      x,
      y,
      z,
      rx,
      ry,
      rz,
    );
  }
  cylinder(x: number, y: number, z: number, r: number, h: number, color: number, rx = 0, n = 12, r2 = r) {
    this.add(new T.CylinderGeometry(r2, r, h, n), color, x, y, z, rx);
  }
  sphere(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    this.add(new T.SphereGeometry(1, 12, 8).scale(w, h, d), color, x, y, z);
  }
  ring(x: number, y: number, z: number, r: number, width: number, color: number, rx = 0) {
    this.add(new T.TorusGeometry(r, width, 7, 26), color, x, y, z, rx);
  }
  bar(a: V, b: V, r: number, color: number, r2 = r, n = 7) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b),
      delta = end.clone().sub(start);
    const mid = start.add(end).multiplyScalar(0.5);
    const shape = new T.CylinderGeometry(r2, r, delta.length(), n);
    shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize()));
    this.add(shape, color, mid.x, mid.y, mid.z);
  }
  mesh(mat: T.Material = new T.MeshPhongMaterial({ vertexColors: true, specular: 0x272522, shininess: 28 })) {
    const mesh = new T.Mesh(mergeGeometries(this.parts)!, mat);
    this.parts = [];
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

export function disposeTree(root: T.Object3D) {
  const used = new Set<T.Material | T.Texture | T.BufferGeometry>();
  root.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Sprite || o instanceof T.Line) {
      if (!(o instanceof T.Sprite)) used.add(o.geometry);
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        used.add(m);
        for (const v of Object.values(m)) if (v instanceof T.Texture) used.add(v);
      }
    }
  });
  used.forEach((o) => o.dispose());
}
