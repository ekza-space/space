import * as T from "three";
import { canvasMap, Kit, seed } from "../kit";

export const oak = "#76442a",
  edge = "#a46d40",
  walnut = "#4b2a1e",
  inset = "#341f19",
  brass = "#d6aa61",
  chalkStone = "#e8d8b8",
  sandstone = "#b8a382",
  cream = "#f7e9ca",
  leather = "#27423a";

// Batch all timber together, including the desks. World-space mapping makes
// the grain continuous across rails and makes the vertical stiles read as wood.
export function timber(k: Kit) {
  const group = k.finish();
  const mesh = group.children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
  const map = canvasMap(512, 512),
    c = map.image.getContext("2d") as CanvasRenderingContext2D;
  const r = seed(4182);
  c.fillStyle = "#f1e7db";
  c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2300; i++) {
    const y = r() * 512,
      x = r() * 512,
      w = 12 + r() * 360;
    c.lineWidth = r() * 1.8;
    c.strokeStyle = r() < 0.4 ? "#fffdfa64" : "#4d301920";
    c.beginPath();
    for (let j = 0; j <= 16; j++) {
      const u = x + (w * j) / 16;
      c.lineTo(u, y + Math.sin(y * 0.08 + u * 0.026) * 1.5 + Math.cos(u * 0.012) * 1.6);
    }
    c.stroke();
  }
  map.wrapS = map.wrapT = T.RepeatWrapping;
  const p = mesh.geometry.attributes.position,
    n = mesh.geometry.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const vertical = Math.abs(n.getX(i)) > 0.75;
    uv[i * 2] = (vertical ? y : x) * 0.68;
    uv[2 * i + 1] = (Math.abs(n.getZ(i)) > 0.75 ? y : z) * 0.87;
  }
  mesh.geometry.setAttribute("uv", new T.BufferAttribute(uv, 2));
  mesh.material.map = map;
  mesh.material.roughness = 0.66;
  return group;
}

// Broad blurred silhouettes from the west windows. They stay stationary
// while the lecturer and students receive the dynamic directional shadow.
export function sunlight(root: T.Group) {
  const map = canvasMap(1024, 1024),
    c = map.image.getContext("2d") as CanvasRenderingContext2D;
  c.shadowBlur = 15;
  c.shadowOffsetX = 1250;
  c.shadowColor = "#fff4dd";
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) c.fillRect(60 - 1250 + 112 * i + 60 * j, 30 + row * 337 + 75 * j, 102, 64);
  const beam = new T.Mesh(
    new T.PlaneGeometry(10.2, 9.12),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      opacity: 0.32,
      blending: T.AdditiveBlending,
      depthWrite: false,
      color: "#ffe1a0",
      toneMapped: false,
    }),
  );
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(-1.32, 0.006, 2.54);
  root.add(beam);
}
