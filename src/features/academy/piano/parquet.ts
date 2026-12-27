import * as T from "three";
import { canvasMap, seed } from "../kit";

// Draw at room scale, including the broad, soft daylight from the high windows.
// The live shadow map remains available for the instrument, keys and players.
export function parquet() {
  const map = canvasMap(1536, 1792);
  const c = map.image.getContext("2d")!;
  const rand = seed(1866);
  c.fillStyle = "#482714";
  c.fillRect(0, 0, 1536, 1792);
  c.save();
  c.translate(768, 896);
  c.rotate(Math.PI / 4);
  const plank = () => {
    const light = 35 + rand() * 15;
    c.fillStyle = "hsl(" + (24 + rand() * 6) + " 43% " + light + "%)";
    c.fillRect(0, 0, 95.3, 15.4);
    c.fillStyle = "#ffdda950";
    c.fillRect(0, 0, 95, 0.65);
    for (let i = 0; i < 11; i++) {
      c.fillStyle = rand() < 0.5 ? "#ffd39724" : "#35170124";
      c.fillRect(rand() * 46, rand() * 15, 14 + rand() * 35, rand() * 1.1);
    }
  };
  for (let i = -13; i <= 13; i++)
    for (let j = -54; j <= 54; j++) {
      c.save();
      c.translate((i * 6 - j) * 16, (i * 6 + j) * 16);
      plank();
      c.translate(112, 0);
      c.rotate(Math.PI / 2);
      plank();
      c.restore();
    }
  c.restore();
  for (const [inset, width, color] of [
    [225, 36, "#48241a"],
    [225, 19, "#956137"],
    [225, 3, "#f3c788"],
    [255, 4, "#502b19"],
  ] as const) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.strokeRect(inset, inset, 1536 - inset * 2, 1792 - inset * 2);
  }
  const shade = c.createRadialGradient(788, 910, 60, 768, 896, 845);
  shade.addColorStop(0, "#30150738");
  shade.addColorStop(0.55, "#30150768");
  shade.addColorStop(1, "#170a05e8");
  c.fillStyle = shade;
  c.fillRect(0, 0, 1536, 1792);
  c.save();
  c.transform(1, 0.34, -0.16, 1, 0, -180);
  c.filter = "blur(7px)";
  for (let w = 0; w < 5; w++) {
    const sun = c.createLinearGradient(0, 0, 1170, 0);
    sun.addColorStop(0, "#ffd99505");
    sun.addColorStop(0.45, "#ffe2ac98");
    sun.addColorStop(1, "#ffd59800");
    c.fillStyle = sun;
    for (let x = 0; x < 5; x++) for (let y = 0; y < 4; y++) c.fillRect(x * 236, w * 356 + y * 57, 224, 53);
  }
  c.restore();
  const mesh = new T.Mesh(
    new T.PlaneGeometry(16, 18.66),
    new T.MeshStandardMaterial({ map, roughness: 0.48 }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return mesh;
}
