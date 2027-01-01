import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { Kit, dispose, halo, type XYZ } from "../academy/kit";

const gold = "#ffc055", ivory = "#fff2d6", skin = "#edb58c", hair = "#975031";

// The two sloping faces on each side of the quill catch the light separately.
function feather(length: number, rise: number, width: number) {
  const vertices: number[] = [], triangles: number[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const x = t * length, y = t * rise - .12 * Math.sin(t * Math.PI);
    const r = width * Math.sin(t * Math.PI) ** .68;
    vertices.push(x, y - r, 0, x, y, .63 * r, x, y + r, 0, x, y, -.45 * r);
    for (let j = 0; j < 4; j++) {
      const v = i * 4 + j, u = i * 4 + (j + 1) % 4;
      if (i < 8) triangles.push(v, v + 4, u, u, v + 4, u + 4);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  return geo.setIndex(triangles);
}

function wing() {
  const k = new Kit();
  for (let i = 0; i < 8; i++) {
    const length = 1.59 - .051 * i - .012 * i * i;
    const rise = .95 - .222 * i;
    k.add(feather(length, rise, .17), i % 2 ? "#ffc05e" : "#ffd980", [0, 0, i * .013]);
  }
  for (let i = 0; i < 6; i++) {
    k.add(feather(1.17 - .118 * i, .72 - .202 * i, .132), i % 2 ? "#fff0bc" : "#ffe799", [0, .06, .105 + i * .012]);
  }
  return k.finish();
}

function messenger(mobile: boolean) {
  const k = new Kit();
  const detail = mobile ? 1 : 2;
  k.cyl([0, .55, 0], .216, .91, ivory, .474, 20);
  k.cyl([0, .138, 0], .46, .055, gold, .48, 20);
  k.cyl([0, 1.173, 0], .31, .398, "#fff9ec", .209, 16);
  k.cyl([0, 1.012, 0], .239, .093, gold, .23);
  k.ball([0, 1.354, -.009], [.351, .124, .298], ivory, detail);
  k.ball([0, 1.413, .008], [.272, .1, .253], gold, detail);
  k.bar([-.194, 1.394, .19], [.167, 1.013, .174], .052, gold, .064);
  k.ball([0, 1.756, -.08], [.365, .377, .334], hair, detail + 1);
  k.ball([0, 1.757, .061], [.308, .321, .271], skin, detail + 1);
  k.ball([0, 1.715, .327], [.034, .032, .027], skin);
  for (const s of [-1, 1]) {
    k.ball([s * .129, .066, .16], [.088, .066, .17], "#bc6d39");
    const shoulder: XYZ = [s * .245, 1.31, .017];
    const elbow: XYZ = [s * .466, 1.113, .095];
    const wrist: XYZ = [s * .715, 1.208, .251];
    k.bar(shoulder, elbow, .153, ivory, .155);
    k.ball(elbow, [.159, .159, .159], ivory);
    k.bar(elbow, wrist, .199, "#fff7e6", .148, 14);
    k.bar([s * .68, 1.194, .229], wrist, .204, gold, .198, 14);
    k.ball([s * .783, 1.257, .301], [.138, .081, .085], skin, detail, 0, [0, 0, s * .55]);
    k.ball([s * .755, 1.317, .286], [.044, .059, .054], skin);
    k.ball([s * .281, 1.777, .066], [.087, .228, .128], hair, detail, 0, [0, 0, s * .23]);
    k.ball([s * .141, 1.998, .158], [.187, .094, .117], "#ac6637", detail, 0, [0, 0, -s * .52]);
    k.ball([s * .179, 1.676, .272], [.054, .023, .017], "#e88e74");
    for (const d of [-1, 1]) {
      k.bar([s * .111, 1.74, .317], [s * (.111 + d * .048), 1.762, .316 - d * .021], .013, "#422329", .01, 6);
    }
    k.bar([0, 1.638, .31], [s * .053, 1.659, .311], .011, "#a75043", .009, 6);
  }
  k.ring([0, 1.768, -.279], .459, .023, "#ffe589", [0, 0, 0], 2);
  halo(k.group, [0, 1.768, -.353], 1.78, 1.78, "#ffcf74", .86);
  halo(k.group, [0, 1.181, -.529], 4.65, 3.78, "#ffb353", .43);

  const root = k.finish();
  const wings = [wing(), wing()];
  wings[0].scale.x = -1;
  wings[0].position.set(-.212, 1.19, -.39);
  wings[1].position.set(.212, 1.19, -.39);
  root.add(...wings);
  root.visible = false;
  const surfaces: T.Material[] = [];
  root.traverse(part => {
    if (!(part instanceof T.Mesh || part instanceof T.Sprite)) return;
    part.castShadow = part.receiveShadow = false;
    const mat = part.material;
    mat.transparent = true;
    if (mat instanceof T.MeshStandardMaterial) {
      mat.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
           totalEmissiveRadiance += diffuseColor.rgb * vec3(1.,.89,.71) * (.79 + .18 * normal.y);`
        );
      };
    }
    surfaces.push(mat);
  });
  const alphas = surfaces.map(m => m.opacity);
  function reveal(p: number) {
    root.visible = p > 0;
    if (!root.visible) return;
    const amount = T.MathUtils.smoothstep(p, 0, 1);
    surfaces.forEach((m, i) => { m.opacity = alphas[i] * amount; });
    wings[0].rotation.z = .57 * (1 - amount);
    wings[1].rotation.z = -.57 * (1 - amount);
  }
  return { root, reveal };
}

export function Angel({ progress, mobile }: { progress: { value: number }; mobile: boolean }) {
  const model = useMemo(() => messenger(mobile), [mobile]);
  useEffect(() => () => dispose(model.root), [model]);
  useFrame(() => model.reveal(progress.value));
  return <primitive object={model.root} dispose={null} />;
}
