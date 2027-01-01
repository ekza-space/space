import { useEffect, useMemo } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as T from "three";
import { Kit, dispose, type XYZ } from "../academy/kit";
import type { Motion, Speaker } from "./model";

const gold = "#ffc251", light = "#ffe096", ivory = "#fff0cb", wood = "#8a4826";
const sides = [-1, 1];
const costumes = {
  shepherd:  { robe: "#b86735", cloak: "#337377", scarf: "#f6ce86", hair: "#55302b", skin: "#ce895b" },
  shepherd2: { robe: "#51678c", cloak: "#ae4638", scarf: "#ffe8bb", hair: "#3d242b", skin: "#e5aa77" },
  magus:     { robe: "#146c66", cloak: "#9e1d3d", scarf: gold, hair: "#f3d9b2", skin: "#d4945f" },
  magus2:    { robe: "#394d8e", cloak: "#732d74", scarf: gold, hair: "#2b1922", skin: "#955038" },
};
type Guest = keyof typeof costumes;

// The joints sit at the belt, the collar and the shoulders. Each independently
// animated piece has one vertex-coloured mesh, including its ornaments.
function painted(k: Kit, pivot: XYZ = [0, 0, 0]) {
  const part = k.finish();
  part.position.set(...pivot);
  const mesh = part.children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
  mesh.geometry.translate(-pivot[0], -pivot[1], -pivot[2]);
  mesh.castShadow = false;
  mesh.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
       totalEmissiveRadiance += diffuseColor.rgb * vec3(.38, .25, .156);`,
    );
  };
  return part;
}

function headdress(k: Kit, guest: Guest, detail: number) {
  const { hair, cloak, scarf } = costumes[guest];
  if (guest === "magus") {
    // A flared gold circlet with sapphire cabochons and eight raised points.
    k.ball([0, .292, -.018], [.304, .193, .29], cloak, detail);
    k.cyl([0, .263, -.012], .335, .118, gold, .32);
    k.cyl([0, .277, -.012], .338, .04, "#b46a23", .338);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, x = Math.sin(a), z = Math.cos(a);
      const h = i % 2 ? .111 : .175;
      k.cyl([x * .319, .324 + h / 2, z * .319 - .012], .016, h, light, .087, 4, 0, [0, a, 0]);
      k.ball([x * .319, .33 + h, z * .319 - .012], [.031, .031, .031], gold, 0);
      k.ball([x * .342, .28, z * .342 - .012], [.037, .054, .037], "#2478a3", 0);
    }
  } else if (guest === "magus2") {
    k.ball([0, .32, -.036], [.391, .211, .388], "#209da0", detail);
    for (const s of sides) {
      k.ball([s * .038, .292, -.012], [.37, .1, .408], s < 0 ? "#176477" : "#51bfac", detail, 0, [0, 0, s * .23]);
    }
    k.ball([.091, .522, .334], [.079, .228, .045], ivory, 1, 0, [-.23, .1, -.4]);
    k.ball([0, .295, .397], [.095, .112, .039], gold);
    k.ball([0, .295, .429], [.069, .08, .036], "#ba1842");
  } else if (guest === "shepherd") {
    k.ball([0, -.021, -.169], [.382, .475, .297], scarf, detail);
    k.ball([0, .221, -.058], [.392, .213, .341], scarf, detail);
    k.cyl([0, .243, -.051], .398, .067, cloak, .392, 16, 0, [0, 0, -.065]);
    for (const s of sides)
      k.ball([s * .303, -.094, .011], [.084, .405, .187], scarf, 1, 0, [0, 0, .115 * s]);
  } else {
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      k.ball([Math.sin(a) * .228, .252, Math.cos(a) * .205], [.129, .143, .127], hair);
    }
    k.cyl([0, .259, -.05], .371, .073, cloak, .365, 16, 0, [0, 0, .06]);
  }
}

function face(guest: Guest, detail: number) {
  const k = new Kit();
  const { skin, hair } = costumes[guest];
  const youth = guest === "shepherd2";
  k.ball([0, .021, -.083], [.342, .356, .331], hair, detail);
  if (!youth) {
    k.ball([0, -.193, .1], [.293, .247, .207], hair, detail);
    for (const s of sides) {
      k.ball([s * .064, -.123, .316], [.092, .04, .041], hair, 1, 0, [0, 0, -s * .24]);
      if (guest === "magus") k.ball([s * .087, -.291, .179], [.12, .176, .108], hair);
    }
  }
  k.ball([0, 0, .052], [.298, .307, .269], skin, detail);
  k.ball([0, -.039, .328], [.035, .034, .031], skin);
  for (const s of sides) {
    k.ball([s * .278, -.026, .031], [.058, .07, .06], skin);
    k.ball([s * .16, -.066, .278], [.047, .021, .016], guest === "magus2" ? "#b35b45" : "#e68a67");
    for (const d of sides) {
      k.bar([s * .109, .001, .312], [s * (.109 + d * .048), .023, .312 - d * .02],
        .011, "#281824", .012, 5);
    }
    if (youth) k.bar([0, -.11, .306], [s * .042, -.096, .308], .009, "#924731", .009, 5);
  }
  headdress(k, guest, detail);
  const head = painted(k);
  head.position.y = .36;
  return head;
}

function hem(guest: Guest) {
  const k = new Kit();
  const { robe, cloak, scarf } = costumes[guest];
  for (const s of sides) k.ball([s * .18, .067, .209], [.126, .078, .213], "#5c3329");
  k.cyl([0, .462, 0], .277, .685, robe, .446);
  k.cyl([0, .174, 0], .445, .046, scarf, .454);
  k.bar([0, .097, -.176], [0, .861, -.12], .32, cloak, .436, 14);
  if (guest === "shepherd" || guest === "shepherd2") {
    // The crook stays planted while the shepherd leans in.
    const sign = guest === "shepherd" ? 1 : -1;
    k.bar([sign * .421, 0, .355], [sign * .475, 1.83, .275], .035, wood, .043, 8);
    k.add(new T.TorusGeometry(.141, .035, 6, 16, Math.PI * 1.28), wood, [sign * .616, 1.83, .275],
      [0, sign > 0 ? Math.PI : 0, 0]);
    for (const y of [1.33, 1.38, 1.77]) k.cyl([sign * .464, y, .298], .048, .04, scarf, .048, 8);
  }
  return painted(k);
}

function offerings(k: Kit, guest: Guest) {
  if (guest === "magus") {
    // An open, brass-bound chest of gold.
    k.box([0, .945, .505], [.452, .199, .305], wood);
    k.box([0, 1.131, .327], [.453, .206, .048], "#ac5e2a", [-.246, 0, 0]);
    for (const y of [.864, 1.034]) k.box([0, y, .505], [.463, .035, .316], gold);
    for (const s of sides) k.box([s * .152, .951, .505], [.034, .20, .318], gold);
    for (let i = -1; i < 2; i++) {
      k.cyl([i * .127, 1.05, .534], .064, .052 - .019 * i, light, .064, 9);
      k.cyl([i * .11, 1.064, .418], .057, .065, gold, .057, 9);
    }
    k.box([0, .99, .676], [.062, .081, .023], gold);
  } else {
    // Two stoppered jars, one of frankincense, one of myrrh.
    for (const s of sides) {
      const x = s * .153;
      k.cyl([x, .905, .497], .074, .089, gold, .127, 10);
      k.ball([x, 1.04, .497], [.139, .154, .139], s > 0 ? "#cc562e" : light);
      k.cyl([x, 1.14, .497], .125, .04, gold, .145, 12);
      k.cyl([x, 1.198, .497], .042, .111, light, .104, 10);
      k.ball([x, 1.265, .497], [.052, .046, .052], gold);
    }
  }
}

function pilgrim(guest: Guest, detail: number) {
  const { robe, cloak, scarf, skin } = costumes[guest];
  const royal = guest === "magus" || guest === "magus2";
  const k = new Kit(), arms = new Kit();
  k.cyl([0, .979, 0], .317, .518, robe, .305);
  k.cyl([0, .752, 0], .315, .093, scarf);
  k.ball([0, 1.029, -.136], [.423, .35, .35], cloak, detail);
  k.ball([0, 1.238, -.025], [.357, .143, .326], scarf, detail);
  for (const s of sides) {
    const elbow: XYZ = [s * .382, .895, .156];
    const hand: XYZ = royal ? [s * .255, .89, .465]
      : s === (guest === "shepherd" ? 1 : -1) ? [s * .46, 1.113, .286]
      : guest === "shepherd" ? [-.097, 1.111, .348] : [.323, 1.114, .491];
    k.bar([s * .15, 1.243, .17], [s * .044, 1.018, .279], .019, scarf, .025, 6);
    arms.bar([s * .216, 1.172, -.03], elbow, .142, cloak, .165);
    arms.ball(elbow, [.145, .145, .145], cloak);
    arms.bar(elbow, hand, .116, robe, .143);
    const cuff: XYZ = [
      hand[0] * .8 + elbow[0] * .2,
      hand[1] * .8 + elbow[1] * .2,
      hand[2] * .8 + elbow[2] * .2,
    ];
    arms.bar(cuff, hand, .115, scarf, .128);
    arms.ball(hand, [.098, .103, .096], skin);
    if (!royal) {
      for (let i = 0; i < 4; i++) {
        arms.ball([s * (.215 + i * .041), 1.184 - i * .043, .021], [.132, .117, .143], ivory);
      }
    }
  }
  k.ball([0, 1.044, .318], [.048, .058, .027], royal ? "#faad3e" : wood);
  if (royal) offerings(arms, guest);

  const root = hem(guest);
  const waist = painted(k, [0, .745, 0]);
  const hands = painted(arms, [0, 1.18, 0]);
  const head = face(guest, detail);
  const collar = new T.Group();
  collar.position.y = 1.239;
  collar.add(head);
  waist.add(collar, hands);
  // Express the upper-body joints relative to the belt.
  collar.position.y -= .745;
  hands.position.y -= .745;
  root.add(waist);
  const scale = guest === "shepherd2" ? .897 : guest === "magus2" ? 1.075 : 1;
  root.scale.setScalar(scale);
  return { root, waist, collar, hands };
}

function sheep(detail: number) {
  const body = new Kit(), face = new Kit();
  const wool = "#fff4d7", skin = "#dc9e72";
  body.ball([0, .376, 0], [.269, .244, .398], wool, detail);
  for (const s of sides) {
    for (const z of [-.18, .18]) {
      body.cyl([s * .129, .151, z], .054, .244, skin, .048, 6);
      body.cyl([s * .129, .041, z], .054, .077, "#704433", .061, 6);
    }
    for (let i = 0; i < 3; i++)
      body.ball([s * .145, .487, (i - 1) * .192], [.136, .152, .158], ivory);
    face.ball([s * .181, .09, .078], [.138, .046, .069], skin, 1, 0, [0, 0, -s * .38]);
    face.ball([s * .084, .054, .207], [.02, .026, .019], "#311e2b");
    face.ball([s * .073, .184, .084], [.118, .092, .109], wool);
  }
  face.ball([0, .06, .082], [.174, .185, .156], "#edc299", detail);
  face.ball([0, -.021, .216], [.036, .023, .034], "#5c372c");
  face.ball([0, .216, .097], [.095, .081, .101], ivory);
  const root = painted(body), head = painted(face);
  head.position.set(0, .456, .288);
  root.add(head);
  return { root, head };
}

const cast = [
  ["shepherd", -2.95, 1.66], ["shepherd2", -4.18, .54],
  ["magus", 2.95, 1.66], ["magus2", 4.18, .54],
] as const;

const flock = [
  ["shepherd", -2.24, 2.603], ["shepherd2", -3.847, 2.244],
] as const;
const ease = T.MathUtils.smoothstep;

function makeVisitors(mobile: boolean) {
  const detail = mobile ? 1 : 2;
  const guests = cast.map(([id, x, z], index) => {
    const { root, hands, collar, waist } = pilgrim(id, detail);
    const royal = x > 0;
    const side = Math.sign(x), rear = index % 2;
    const animate = (m: Motion) => {
      const t = m.reduced ? 0 : m.time;
      const progress = royal ? m.magi : m.shepherds;
      const p = ease(progress, .14 * rear, .89 + .11 * rear);
      root.visible = p > 0;
      if (!root.visible) return;
      const stride = p * 11 * Math.PI + index;
      const walk = m.reduced ? 0 : Math.sin(p * Math.PI);
      const active = m.active === id;
      const bow = royal ? m.birth * ease(p, .64, .98) : 0;
      root.position.set(x + side * (4 - rear * .5) * (1 - p), .054 * walk * Math.abs(Math.sin(stride)),
        z + (1 - p) * (.38 + .29 * rear));
      root.rotation.y = -side * (1.37 - (.62 + .18 * rear) * p + .048 * walk * Math.sin(stride));
      waist.rotation.z = .045 * walk * Math.sin(stride);
      waist.rotation.x = .015 + .177 * bow + .009 * Math.sin(t * 1.25 + index);
      hands.rotation.x = royal ? -.185 * bow + .027 * Math.sin(t + index) : 0;
      collar.rotation.x = active ? .062 + .045 * Math.sin(t * 3.8) : .123 + .133 * bow + .027 * Math.sin(t + index);
      collar.rotation.y = active ? side * .47 : -.096 * side + .052 * Math.cos(t * .81 + index);
    };
    return { id, root, animate };
  });
  const lambs = flock.map(([id, x, z], index) => {
    const { root, head } = sheep(detail);
    root.scale.setScalar(index ? 1.07 : .84);
    const animate = (m: Motion) => {
      const p = ease(m.shepherds, .12 + .18 * index, 1);
      root.visible = p > 0;
      if (!root.visible) return;
      const t = m.reduced ? 0 : m.time;
      const bounce = m.reduced ? 0 : .055 * Math.abs(Math.sin(p * Math.PI * 17)) * Math.sin(Math.PI * p);
      root.position.set(x - (5 - index) * (1 - p), bounce, z);
      root.rotation.y = 1.41 - p * (index ? 1.67 : .49);
      head.rotation.x = .084 + .415 * ease(Math.sin(t * 1.35 + index * 3), .13, 1);
      head.rotation.y = .22 * Math.cos(t + index);
    };
    return { id, root, animate };
  });
  return [...guests, ...lambs];
}

// The hall's baked shadows cannot move with the procession. Soft contact
// ellipses for all six figures use one instanced draw.
function footprints(count: number) {
  const shape = new T.CircleGeometry(1, 16).rotateX(-Math.PI / 2);
  const rgba = new Float32Array(shape.attributes.position.count * 4);
  rgba.set([.02, .014, .03, .55]);
  shape.setAttribute("color", new T.BufferAttribute(rgba, 4));
  const mat = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  const mesh = new T.InstancedMesh(shape, mat, count);
  mesh.frustumCulled = false;
  const transform = new T.Matrix4();
  let flockProgress = -1, caravanProgress = -1;
  return {
    mesh,
    update(models: ReturnType<typeof makeVisitors>, motion: Motion) {
      if (flockProgress === motion.shepherds && caravanProgress === motion.magi) return;
      flockProgress = motion.shepherds;
      caravanProgress = motion.magi;
      let n = 0;
      for (const [index, { root }] of models.entries()) {
        if (!root.visible) continue;
        const size = root.scale.x * (index >= cast.length ? .47 : .74);
        transform.makeScale(size, 1, size).setPosition(root.position.x, .02, root.position.z);
        mesh.setMatrixAt(n++, transform);
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

type Props = { mobile: boolean; motion: Motion; onSelect?: (who: Speaker) => void };

export function Visitors({ mobile, motion, onSelect }: Props) {
  const models = useMemo(() => makeVisitors(mobile), [mobile]);
  const shade = useMemo(() => footprints(models.length), [models]);
  useEffect(() => () => {
    models.forEach(({ root }) => dispose(root));
    shade.mesh.dispose();
    dispose(shade.mesh);
  }, [models, shade]);
  useFrame(() => {
    for (const model of models) model.animate(motion);
    shade.update(models, motion);
  });
  return <>
    <primitive object={shade.mesh} />
    {models.map(({ root, id }, index) =>
      <primitive key={index} object={root} dispose={null}
        onClick={onSelect ? (event: ThreeEvent<MouseEvent>) => {
          if (event.delta > 5 || !root.visible) return;
          event.stopPropagation();
          onSelect(id);
        } : undefined} />)}
  </>;
}
