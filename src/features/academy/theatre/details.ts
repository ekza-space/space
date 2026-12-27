import * as T from "three";
import { canvasMap, Kit } from "../kit";
import { brass, edge, inset, oak, walnut } from "./materials";

// A new faculty device, constructed with straightedge and compass.
function device(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.save();
  c.translate(x, y);
  c.strokeStyle = "#efcb7d";
  c.lineWidth = 2.6;
  function circle(x: number, y: number, r: number) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.stroke();
  }
  circle(0, 0, r);
  circle(0, 0, r * 0.91);
  for (let i = 0; i < 6; i++) {
    circle(0, r * 0.43, r * 0.43);
    c.rotate(Math.PI / 3);
  }
  c.fillStyle = "#f4d899";
  for (let i = 0; i < 12; i++) {
    c.rotate(Math.PI / 6);
    c.fillRect(-2, -r, 4, r * 0.08);
  }
  c.restore();
}

function face(root: T.Group, map: T.CanvasTexture, x: number, y: number, z: number, w: number, h: number) {
  const mesh = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
  );
  mesh.position.set(x, y, z);
  root.add(mesh);
  return mesh;
}

function standard() {
  const map = canvasMap(256, 768),
    c = map.image.getContext("2d") as CanvasRenderingContext2D;
  c.moveTo(6, 0);
  c.lineTo(250, 0);
  c.lineTo(250, 687);
  c.lineTo(128, 758);
  c.lineTo(6, 687);
  c.closePath();
  const grad = c.createLinearGradient(0, 0, 256, 0);
  ["#45191a", "#853633", "#581b1d", "#742622", "#4f1b1b", "#8a3833", "#531d20"].forEach((col, i) =>
    grad.addColorStop(i / 6, col),
  );
  c.fillStyle = grad;
  c.fill();
  c.strokeStyle = "#deb86e";
  c.lineWidth = 8;
  c.stroke();
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(19, 4);
  c.lineTo(19, 676);
  c.lineTo(128, 739);
  c.lineTo(237, 676);
  c.lineTo(237, 4);
  c.stroke();
  device(c, 128, 196, 86);
  c.fillStyle = "#f5d992";
  c.font = "76px Georgia, serif";
  c.textAlign = "center";
  c.fillText("∑", 128, 445);
  c.fillRect(127, 496, 2, 112);
  c.translate(128, 632);
  c.rotate(Math.PI / 4);
  c.fillRect(-9, -9, 18, 18);
  return map;
}

export function regalia(k: Kit, w: Kit) {
  const banner = standard();
  for (const s of [-1, 1]) {
    const x = s * 3.614;
    k.bar([x - 0.451, 4.52, -2.047], [x + 0.451, 4.52, -2.047], 0.022, brass);
    for (const v of [-1, 1]) k.ball([x + 0.456 * v, 4.52, -2.047], [0.036, 0.036, 0.036], brass, 1, 1);
    face(k.group, banner, x, 3.396, -2.022, 0.75, 2.25);
  }
  // An ivory dial and gilt laurel branches above the slate.
  const y = 4.266;
  const dial = canvasMap(512, 512),
    c = dial.image.getContext("2d") as CanvasRenderingContext2D;
  k.cyl([0, y, -1.92], 0.487, 0.228, walnut, 0.535, 48, 0, [Math.PI / 2, 0, 0]);
  k.ring([0, y, -1.79], 0.436, 0.032, brass);
  k.ring([0, y, -1.801], 0.382, 0.024, inset);
  const clock = face(k.group, dial, 0, y, -1.772, 0.754, 0.754);
  // Keep the dial on local time without a timer or extra draws while out of view.
  let minute = -1;
  clock.onBeforeRender = () => {
    const stamp = Math.floor(Date.now() / 60000);
    if (stamp === minute) return;
    minute = stamp;
    const now = new Date(stamp * 60000);
    const hours = (now.getHours() % 12) + now.getMinutes() / 60;
    c.clearRect(0, 0, 512, 512);
    c.save();
    c.translate(256, 256);
    c.fillStyle = "#ffedc7";
    c.beginPath();
    c.arc(0, 0, 252, 0, 2 * Math.PI);
    c.fill();
    c.fillStyle = "#443023";
    c.font = "49px Georgia, serif";
    c.textAlign = "center";
    const roman = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
    for (let i = 0; i < 60; i++) {
      c.fillRect(-2.5, -239, 5, i % 5 === 0 ? 22 : 9);
      if (i % 5 === 0) c.fillText(roman[i / 5], 0, -165);
      c.rotate(Math.PI / 30);
    }
    for (const [angle, length] of [
      [(hours * Math.PI) / 6, 117],
      [(now.getMinutes() * Math.PI) / 30, 172],
    ]) {
      c.save();
      c.rotate(angle);
      c.fillRect(-6, -length, 12, length + 26);
      c.restore();
    }
    c.beginPath();
    c.arc(0, 0, 14, 0, 2 * Math.PI);
    c.fill();
    c.restore();
    dial.needsUpdate = true;
  };
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const x = 0.53 + i * 0.092,
        h = y - 0.28 + i * i * 0.003;
      for (const up of [-1, 1])
        k.ball([s * x, h + up * 0.053, -2.124], [0.1, 0.033, 0.019], brass, 0, 1, [
          0,
          0,
          s * (up * 0.6 + i * 0.045),
        ]);
      k.bar([s * x, h, -2.127], [s * (x + 0.094), y - 0.28 + (i + 1) ** 2 * 0.003, -2.127], 0.01, brass);
    }
    for (const h of [4.06, 4.13]) {
      w.box([s * 2.319, h, -2.161], [1.48, 0.022, 0.02], edge);
    }
    for (let i = 0; i < 3; i++)
      k.box([s * (1.67 + i * 0.58), 4.3, -2.13], [0.066, 0.066, 0.025], brass, [0, 0, 0.785], 1);
  }
}

// A physical armillary sphere on the demonstration stand.
export function armillary(k: Kit, w: Kit) {
  const x = -3.96,
    z = -0.825,
    y = 1.81;
  w.box([x, 0.07, z], [0.937, 0.14, 0.898], walnut);
  w.box([x, 0.577, z], [0.785, 0.92, 0.748], oak);
  w.box([x, 0.59, z + 0.38], [0.666, 0.747, 0.036], inset);
  w.box([x, 0.59, z + 0.405], [0.613, 0.692, 0.028], walnut);
  w.box([x, 1.076, z], [0.966, 0.109, 0.931], edge);
  k.cyl([x, 1.161, z], 0.187, 0.063, brass, 0.247, 24, 1);
  k.cyl([x, 1.271, z], 0.045, 0.18, brass, 0.101, 16, 1);
  k.bar([x - 0.246, y - 0.521, z], [x + 0.246, y + 0.521, z], 0.015, brass);
  k.ball([x, y, z], [0.108, 0.108, 0.108], "#306168", 2, 1);
  k.ring([x, y, z], 0.461, 0.022, brass);
  for (let j = 0; j < 4; j++) k.ring([x, y, z], 0.383, 0.012, brass, [0, j * 0.785, -0.42]);
  for (const a of [-1, 0, 1])
    k.ring([x, y + a * 0.179, z], a ? 0.337 : 0.398, 0.015, brass, [1.34, 0.12, 0.43]);
  k.ring([x, y, z], 0.422, 0.021, brass, [1.073, 0.483, 0]);
  k.ball([x + 0.246, y + 0.521, z], [0.052, 0.052, 0.052], brass, 1, 1);
}
