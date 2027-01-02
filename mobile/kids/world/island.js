import * as THREE from "three";

const tau = Math.PI * 2;

// One indexed mesh per moving group, including the little details. Reuse
// smooth primitive normals so a round canopy only needs a handful of rings.
function batch() {
  const positions = [], normals = [], colors = [], indices = [];
  const matrix = new THREE.Matrix4(), normal = new THREE.Matrix3();
  const v = new THREE.Vector3(), tint = new THREE.Color();
  const ball = new THREE.SphereGeometry(1, 9, 6);
  const bud = new THREE.SphereGeometry(1, 6, 4);
  const stick = new THREE.CylinderGeometry(0.82, 1, 1, 7);
  const orientation = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);

  function add(shape, color, x, y, z, a, b, c) {
    const { position, normal: n } = shape.attributes;
    matrix.compose(v.set(x, y, z), orientation, new THREE.Vector3(a, b, c));
    normal.getNormalMatrix(matrix);
    tint.set(color);
    const offset = positions.length / 3;
    for (let i = 0; i < position.count; i++) {
      const shade = 0.9 + 0.1 * position.getY(i);
      v.fromBufferAttribute(position, i).applyMatrix4(matrix);
      positions.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyNormalMatrix(normal);
      normals.push(v.x, v.y, v.z);
      colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
    }
    for (const index of shape.index.array) indices.push(index + offset);
  }

  return {
    oval(color, x, y, z, a, b, c, lean = 0) {
      orientation.setFromAxisAngle(v.set(0, 0, 1), lean);
      add(a < 0.37 ? bud : ball, color, x, y, z, a, b, c);
    },
    branch(x, y, z, dx, dy, dz, r) {
      const length = v.set(dx, dy, dz).length();
      orientation.setFromUnitVectors(up, v.normalize());
      add(stick, "#ad6450", x + dx / 2, y + dy / 2, z + dz / 2, r, length, r);
    },
    finish(scene, name) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
      mesh.name = name;
      scene.add(mesh);
      ball.dispose();
      bud.dispose();
      stick.dispose();
      return mesh;
    },
  };
}

function tree(group, x, y, z, size, palette, lean) {
  const s = size;
  const [leaves, sun, fruit] = palette;
  group.branch(x, y - 0.02, z, lean * s, s * 1.3, 0, s * 0.14);
  group.branch(x + lean * s / 2, y + s * 0.65, z, s * 0.48, s * 0.55, 0, s * 0.075);
  const cx = x + s * lean;
  group.oval(leaves, cx, y + 1.55 * s, z, 0.77 * s, 0.78 * s, 0.69 * s, -lean);
  group.oval(leaves, cx - 0.48 * s, y + 1.35 * s, z + 0.1 * s, 0.49 * s, 0.51 * s, 0.46 * s);
  group.oval(sun, cx + 0.46 * s, y + 1.51 * s, z + 0.16 * s, 0.5 * s, 0.53 * s, 0.48 * s);
  group.oval(sun, cx - 0.07 * s, y + 1.97 * s, z, 0.62 * s, 0.58 * s, 0.6 * s);
  for (const [dx, dy, dz] of [[-0.44, 1.58, 0.58], [0.34, 1.32, 0.61], [0.18, 2.26, 0.47]]) {
    group.oval(fruit, cx + dx * s, y + dy * s, z + dz * s, 0.105 * s, 0.12 * s, 0.105 * s);
  }
}
const apple = ["#30b77b", "#78da66", "#ffcb4e"];
const peach = ["#fe8c91", "#ffb9ab", "#fff1b7"];
const pear = ["#55be70", "#b8dc56", "#ff9669"];

// A single painted map keeps the paths, blades of grass and soft contact
// shadows together. The ground itself remains exactly planar for movement.
function meadow(wide, rx, rz, random) {
  const canvas = document.createElement("canvas");
  const ppm = 1024 / (2 * Math.max(rx, rz));
  canvas.width = Math.ceil(2 * rx * ppm);
  canvas.height = Math.ceil(2 * rz * ppm);
  const g = canvas.getContext("2d");
  g.translate(canvas.width / 2, canvas.height / 2);
  g.scale(canvas.width / (2 * rx), canvas.height / (2 * rz));
  g.save();
  g.scale(rx, rz);
  const turf = g.createRadialGradient(-0.2, -0.22, 0.05, 0, 0, 1.05);
  turf.addColorStop(0, "#dbef85");
  turf.addColorStop(0.65, "#ace671");
  turf.addColorStop(1, "#76d784");
  g.fillStyle = turf;
  g.fillRect(-1, -1, 2, 2);
  g.restore();

  function dot(x, z, w, h, color) {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, z, w, h, 0, 0, tau);
    g.fill();
  }
  for (let i = 0; i < 160; i++) {
    const x = (random() * 2 - 1) * rx, z = (random() * 2 - 1) * rz;
    const r = 0.2 + random() * 0.85;
    dot(x, z, r, r * 0.75, i % 2 ? "#fcf99625" : "#38b86e17");
  }
  for (let i = 0; i < 460; i++) {
    const x = (random() * 2 - 1) * rx, z = (random() * 2 - 1) * rz;
    dot(x, z, 0.055, 0.028, "#effaa9a0");
    dot(x + 0.09, z + 0.065, 0.028, 0.025, "#effaa9aa");
  }

  // Draw all strokes of a layer before the next so paths join naturally.
  const paths = new Path2D();
  const pads = [];
  if (wide) {
    for (const z of [-3, 2.2]) {
      paths.moveTo(-5, z);
      paths.bezierCurveTo(-4.6, z + 2.5, -1, z + 0.75, 0, z + 1.25);
      paths.bezierCurveTo(1, z + 1.43, 4.7, z + 2.04, 5, z);
      for (const x of [-5, 0, 5]) {
        pads.push([x, z]);
        paths.moveTo(x, z);
        paths.lineTo(x, z + 1.25);
      }
    }
    for (const x of [-5, 0, 5]) {
      paths.moveTo(x, -1.75);
      const bend = x === 0 ? 1.1 : Math.sign(x) * 1.6;
      paths.bezierCurveTo(x + bend, -1, x + bend * 0.5, 0.85, x, 2.2);
    }
  } else {
    paths.moveTo(0, -3.75);
    paths.bezierCurveTo(0.95, -2.6, -0.86, -0.35, 0, 1.25);
    paths.bezierCurveTo(0.76, 2.65, -0.82, 4.7, 0, 6.25);
    for (const z of [-5, 0, 5]) {
      for (const x of [-2.45, 2.45]) {
        pads.push([x, z]);
        paths.moveTo(x, z);
        paths.bezierCurveTo(x, z + 1.52, x * 0.63, z + 1.68, 0, z + 1.25);
      }
    }
  }
  g.lineCap = "round";
  for (const [w, color] of [[1.13, "#86cf68"], [0.95, "#ebc580"], [0.8, "#ffe6ac"]]) {
    g.lineWidth = w;
    g.strokeStyle = color;
    g.stroke(paths);
    for (const [x, z] of pads) {
      const r = 0.77 + w * 0.5;
      dot(x, z, r, r, color);
    }
  }
  g.lineWidth = 0.08;
  g.setLineDash([0.11, 0.52]);
  g.strokeStyle = "#fffbdb";
  g.stroke(paths);
  g.setLineDash([]);

  function shadow(x, z, r) {
    g.save();
    g.translate(x + r * 0.14, z - r * 0.11);
    g.scale(r, r * 0.75);
    const shade = g.createRadialGradient(0, 0, 0.12, 0, 0, 1);
    shade.addColorStop(0, "#226e58a8");
    shade.addColorStop(1, "#226e5800");
    dot(0, 0, 1, 1, shade);
    g.restore();
  }
  return { canvas, dot, shadow };
}

// Tapered bands give the floating garden a rounded turf lip and layers of
// golden soil. The top shares the exact outline of the first band.
function ground(scene, rx, rz, canvas) {
  const count = 96;
  const edge = [
    [1, 0, "#7bda7c"], [1.035, -0.15, "#76d96b"], [1.035, -0.4, "#4ebd72"],
    [1.02, -0.61, "#358f6f"], [0.995, -0.71, "#bb7057"], [0.995, -0.88, "#f5b064"],
    [0.982, -1.15, "#ecac6e"], [0.962, -1.3, "#e09369"], [0.957, -1.53, "#cc7856"],
    [0.93, -1.75, "#a36566"], [0.79, -2.03, "#8c596b"], [0.45, -2.49, "#915a74"],
    [0, -2.76, "#915a74"],
  ];
  const vertices = [], colors = [], indices = [], face = [0, 0, 0], uv = [0.5, 0.5], top = [];
  for (let i = 0; i < count; i++) {
    const angle = tau * i / count;
    const r = 0.985 + 0.012 * Math.sin(angle * 5 + 2.2) + 0.01 * Math.cos(angle * 9);
    const x = rx * Math.cos(angle) * r, z = rz * Math.sin(angle) * r;
    const dip = 0.05 * Math.sin(11 * angle) + 0.07 * Math.cos(6 * angle);
    const next = (i + 1) % count;
    edge.forEach(([radius, level, color], j) => {
      vertices.push(x * radius, level + dip * Math.min(-level, 1), z * radius);
      const c = new THREE.Color(color);
      colors.push(c.r, c.g, c.b);
      if (j === 0) return;
      const a = i * edge.length + j, b = next * edge.length + j;
      indices.push(a - 1, b - 1, a, a, b - 1, b);
    });
    face.push(x, 0, z);
    uv.push(x / (2 * rx) + 0.5, 0.5 - z / (2 * rz));
    top.push(0, next + 1, i + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  scene.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })));

  const turf = new THREE.BufferGeometry();
  turf.setAttribute("position", new THREE.Float32BufferAttribute(face, 3));
  turf.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  turf.setIndex(top);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  scene.add(new THREE.Mesh(turf, new THREE.MeshBasicMaterial({ map })));
}

function garden(scene, wide, rx, rz, paint, random) {
  const group = batch();
  const trees = wide ? [
    [-7.4, -3.32, 1.14, apple], [-3.22, -5.15, 0.78, pear],
    [2.77, -5.28, 1.11, peach], [7.6, -2.86, 0.88, apple],
    [8.44, 1.02, 0.92, pear], [-8.28, 0.54, 0.83, peach],
  ] : [
    [-3.4, -6.54, 0.84, apple], [0.27, -7.54, 1.08, peach],
    [4.1, -3.25, 0.76, pear], [-4.56, -2.18, 0.76, peach],
    [4.62, 1.74, 0.83, apple], [-4.23, 3.13, 0.7, apple],
  ];
  for (const [x, z, s, palette] of trees) {
    paint.shadow(x, z, s * 1.65);
    tree(group, x, 0, z, s, palette, 0.36 * (random() - 0.5));
  }

  // Group flowers in patches rather than scattering objects over the paths.
  const beds = wide ? [
    [-7.2, -1.8], [-2.85, -3.8], [2.63, -3.39], [6.8, -4.1],
    [-8, 1.68], [7.6, 2.45], [-5.23, 4.95], [-1.23, 5.85], [4.35, 4.73],
  ] : [
    [-0.08, -6.03], [3.8, -5.32], [-4.24, -2.96], [4.47, -0.46],
    [-4.69, 0.76], [4.17, 3.59], [-3.14, 6.58], [2.07, 7.22], [-1.72, 7.87],
  ];
  const blossoms = ["#fffaf1", "#ff878e", "#fff4eb", "#b795ff"];
  for (const [k, [x, z]] of beds.entries()) {
    const size = 0.74 + 0.43 * random();
    const slope = 0.42 * Math.sin(2.1 * k);
    paint.shadow(x, z, size);
    for (let i = 0; i < 5; i++) {
      const dx = (i - 2) * 0.32;
      const r = (0.25 + 0.17 * random()) * size;
      const p = i % 2 ? "#74c851" : "#31b774";
      group.oval(p, x + dx * size, 0.08, z + dx * slope, r, r * (1.4 - Math.abs(dx)), r);
      group.oval("#a5da57", x + dx * size, r * 0.4, z + dx * slope + 0.21, 0.08, r, 0.11, dx * 1.3);
    }
    for (let i = 0; i < 3; i++) {
      const gap = (i - 1) * 0.43;
      const a = x + gap * size;
      const y = (0.42 + random() * 0.16) * size;
      const b = z + 0.36 + gap * slope;
      const color = blossoms[(i + k) % blossoms.length];
      for (let n = 0; n < 5; n++) {
        const angle = n * tau / 5;
        group.oval(color, a + 0.086 * Math.cos(angle), y + 0.06 * Math.sin(angle),
          b - 0.06 * Math.sin(angle), 0.078, 0.068, 0.071);
      }
      group.oval("#ffbc26", a, y + 0.033, b + 0.033, 0.073, 0.073, 0.075);
    }
  }
  for (let i = 0; i < 94; i++) {
    const theta = random() * tau, radius = 0.84 + 0.118 * random();
    const x = Math.cos(theta) * radius * rx, z = Math.sin(theta) * radius * rz;
    if (beds.some(([a, b]) => Math.hypot(x - a, z - b) < 0.68)) continue;
    const r = random() * 0.065 + 0.058;
    for (let f = 0; f < 5; f++) {
      const angle = f * tau / 5;
      paint.dot(x + Math.cos(angle) * r, z + Math.sin(angle) * r,
        r * 0.78, r * 0.78, i % 4 ? "#fffcee" : "#ff9d9a");
    }
    paint.dot(x, z, r * 0.76, r * 0.76, "#ffb72a");
  }
  group.finish(scene, "Orchard");
}

function cloud(scene, x, y, z, s) {
  const group = batch();
  group.oval("#f3f9ff", 0, 0, 0, 1.74 * s, 0.45 * s, 0.67 * s);
  group.oval("#ffffff", -0.86 * s, s * 0.27, 0, 0.68 * s, 0.53 * s, 0.61 * s);
  group.oval("#ffffff", 0, 0.47 * s, 0, 0.85 * s, 0.86 * s, 0.82 * s);
  group.oval("#f9ffff", 0.88 * s, 0.19 * s, 0.1 * s, 0.68 * s, 0.57 * s, 0.57 * s);
  const mesh = group.finish(scene, "Cloud");
  mesh.position.set(x, y, z);
  return t => { mesh.position.x = x + 0.72 * Math.sin(t * 0.115 + x); };
}

function islet(scene, x, y, z, s, leaves) {
  const group = batch();
  group.oval("#db926c", 0, -0.52, 0, 1.18, 0.84, 0.97);
  group.oval("#85dc6e", 0, 0, 0, 1.33, 0.47, 1.13);
  group.oval("#47ba74", 0.56, 0.41, 0.21, 0.33, 0.37, 0.33);
  tree(group, -0.23, 0.28, 0, 0.75, leaves, 0.14);
  const mesh = group.finish(scene, "Satellite orchard");
  mesh.scale.setScalar(s);
  mesh.position.set(x, y, z);
  return t => { mesh.position.y = y + 0.21 * Math.sin(t * 0.74 + x); };
}

export function createIsland(scene, wide) {
  // Stable placement across repeated visits and orientation changes.
  let seed = 5390;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const rx = wide ? 10 : 5.65, rz = wide ? 6.9 : 9.2;
  const paint = meadow(wide, rx, rz, random);
  garden(scene, wide, rx, rz, paint, random);
  ground(scene, rx, rz, paint.canvas);
  const drift = [
    cloud(scene, -rx * 0.84, -2.8, -rz - 4.6, 1.4),
    cloud(scene, rx * 0.8, -2.9, -rz - 2.96, 1.01),
    cloud(scene, -rx * 0.92, -3.75, rz * 0.35, 1.43),
    cloud(scene, rx * 0.94, -3.4, rz * 0.64, 1.74),
    cloud(scene, -0.25, -2.8, -rz - 7.28, 1.01),
    islet(scene, wide ? -9.32 : -3.88, -0.85, -rz + (wide ? 0.08 : -2.82), 0.68, peach),
    islet(scene, wide ? 9.18 : 4.12, -0.53, -rz + (wide ? 0.48 : -2.26), 0.66, apple),
  ];
  return (seconds, reducedMotion) => {
    for (const animate of drift) animate(reducedMotion ? 0 : seconds);
  };
}
