import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Match the illustrated shelf even before users can read the labels.
const berry = "#ff565f", wave = "#4c98ff", mint = "#2fcca9", grape = "#9569f7";
const sun = "#ffba32", cream = "#fffdfa", ink = "#332551";
const colors = {
  letters: [berry, "#c12c69", "#ffba72"],
  count: [sun, "#ed6530", "#fff38b"],
  keys: [grape, "#5533bb", "#ef9eff"],
  pairs: [mint, "#007b99", "#77ffe1"],
  pattern: [wave, "#2c49c2", "#68edff"],
  mail: ["#fe8ad7", "#8035ad", "#ffce75"],
};

// Three meshes of merged, vertex-painted solids per gate. The small specular
// highlight faces the camera so the symbols stay legible in any host lighting.
function candy() {
  return new THREE.ShaderMaterial({
    vertexColors: true,
    vertexShader: `
      varying vec3 paint;
      varying vec3 n;
      void main() {
        paint = color;
        n = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 paint;
      varying vec3 n;
      void main() {
        vec3 N = normalize(n);
        float light = dot(N, vec3(-.4,.65,.64));
        float highlight = max(0., dot(N, normalize(vec3(-.32,.52,1.))));
        vec3 rgb = paint * (.52 + .62 * max(0.,light));
        rgb += .57 * pow(highlight,32.) + .085 * pow(max(0.,1.-abs(N.z)),2.);
        gl_FragColor = vec4(rgb,1.);
        #include <colorspace_fragment>
      }`,
  });
}

// Keep only the attributes used by candy(). Matrix transforms bake all parts
// of one movable object into a single draw. No texture uploads or SVG parsing.
function batch() {
  const parts = [];
  let anchor = new THREE.Matrix4();
  function at(x, y, z, turn = 0) {
    anchor.makeRotationZ(turn).setPosition(x, y, z);
  }
  function part(geometry, color, x, y, z, turn = 0) {
    const mesh = geometry.index ? geometry.toNonIndexed() : geometry;
    mesh.deleteAttribute("uv");
    mesh.rotateZ(turn).translate(x, y, z).applyMatrix4(anchor);
    const rgb = new THREE.Color(color);
    const data = new Float32Array(mesh.attributes.position.count * 3);
    for (let i = 0; i < data.length; i += 3) rgb.toArray(data, i);
    mesh.setAttribute("color", new THREE.BufferAttribute(data, 3));
    parts.push(mesh);
  }
  function box(x, y, z, w, h, d, r, color) {
    part(new RoundedBoxGeometry(w, h, d, 1, r), color, x, y, z);
  }
  function bead(x, y, z, w, h, d, color) {
    const small = w < .1;
    part(new THREE.SphereGeometry(1, small ? 7 : 12, small ? 5 : 8).scale(w, h, d), color, x, y, z);
  }
  function stroke(points, z, color, width = .081) {
    points.forEach(([x, y], i) => {
      part(new THREE.CircleGeometry(width / 2, 8), color, x, y, z);
      if (!i) return;
      const [a, b] = points[i - 1];
      part(new THREE.PlaneGeometry(Math.hypot(y - b, x - a), width),
        color, (x + a) / 2, (y + b) / 2, z, Math.atan2(y - b, x - a));
    });
  }
  function shape(points, x, y, z, color, d = .04) {
    const path = new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b)));
    part(new THREE.ExtrudeGeometry(path, {
      depth: d, bevelEnabled: true, bevelSize: .016, bevelThickness: .018, bevelSegments: 2,
    }), color, x, y, z);
  }
  function face(x, y, z) {
    for (const dx of [-.091, .091]) bead(x + dx, y, z, .026, .035, .013, ink);
    stroke([[-.036, -.04], [0, -.063], [.036, -.04]].map(([a,b]) => [x+a,y+b]), z, ink, .022);
  }
  function finish(material) {
    const merged = mergeGeometries(parts);
    for (const geometry of parts) geometry.dispose();
    return new THREE.Mesh(merged, material);
  }
  return { at, part, bead, box, shape, stroke, face, finish };
}

function star(n, reach, inset) {
  return Array.from({ length: n * 2 }, (_, i) => {
    const a = i * Math.PI / n, r = i % 2 ? inset : reach;
    return [Math.sin(a) * r, Math.cos(a) * r];
  });
}

function emblem(icon, lang, material) {
  const b = batch();
  function card(x, y, z, turn, w, h, color) {
    b.at(x, y, z, turn);
    b.box(0, 0, -.022, w+.05, h+.05, .135, .068, cream);
    b.box(0, 0, .017, w, h, .135, .066, color);
  }
  const glyph = points => b.stroke(points, .087, cream, .094);
  switch (icon) {
    case "letters":
      card(.344, .07, -.1, -.18, .66, .72, wave);
      if (lang === "ru") glyph([[-.132, .01], [-.132,.21], [.13,.21]]);
      else glyph([[-.132,.01], [-.132,.21], [.054,.21],[.13,.16],[.13,.077],[.053,.01]]);
      glyph([[-.132, .01],[.06,.01],[.146,-.04],[.146,-.15],[.06,-.21],[-.132,-.21],[-.132,.01]]);
      card(-.327, -.042, .046, .2, .66, .72, berry);
      glyph([[-.171,-.21], [0,.21], [.171,-.21]]);
      glyph([[-.107,-.077], [.107,-.077]]);
      break;
    case "count":
      card(-.48, -.058, -.09, .2, .45, .616, mint);
      glyph([[-.092,.106], [.012,.178], [.012,-.175]]);
      glyph([[-.076,-.175],[.11,-.175]]);
      card(.48, -.058, -.09, -.2, .45, .616, grape);
      glyph([[-.103,.145],[-.05,.178],[.046,.178],[.1,.12],[.1,.067],[.02,0],[-.036,0]]);
      glyph([[.02,0],[.108,-.052],[.108,-.128],[.052,-.175],[-.06,-.175],[-.125,-.136]]);
      card(0, .056, .07, .018, .493, .731, "#ff9f1f");
      glyph([[-.126,.115],[-.085,.19],[.04,.21],[.113,.154],[.12,.066],[-.118,-.184],[.135,-.184]]);
      break;
    case "keys":
      card(0, -.052, 0, .095, 1.38, .723, grape);
      for (let i = 0; i < 7; i++) b.box((i - 3) * .172, -.054, .1, .162, .46, .06, .026, cream);
      for (const i of [1,2,4,5,6]) b.box((i - 3.5) * .172, .043, .143, .095, .277, .07, .025, ink);
      for (const i of [0,1]) b.bead(-.51 + i * .12, .25, .085, .042,.042,.018, i ? mint : sun);
      for (const side of [-1,1]) {
        const color = side < 0 ? wave : berry;
        b.at(side*.39, .404, .075, -.21 * side);
        b.bead(0, 0, 0, .11,.08,.046, color);
        b.stroke([[.074,.013],[.074,.184],[.153,.146]], 0, color, .059);
      }
      break;
    case "pairs":
      for (const side of [-1,1]) {
        card(side * .344, .021, side * .096, -.214 * side, .635, .842, side < 0 ? grape : berry);
        b.shape(star(5,.277,.155), 0,0,.088,sun);
        b.face(0,.01,.15);
      }
      break;
    case "pattern":
      b.at(-.34, -.165, -.044, .155);
      b.box(0,0,0,.622,.604,.19,.085,wave);
      b.face(0,0,.101);
      b.at(.34,-.16,0);
      b.bead(0,0,0,.34,.34,.135,berry);
      b.face(0,.016,.143);
      b.at(0,.215,.11,-.035);
      b.shape([[-.316,-.173],[0,.297],[.316,-.173]],0,0,0,sun,.073);
      b.face(0,-.04,.099);
      break;
    case "mail":
      b.at(-.17,.071,-.06,.226);
      b.bead(0,0,0,.487,.487,.11,sun);
      b.bead(-.22,.19,.1,.063,.065,.016,"#ee8620");
      b.bead(-.31,-.01,.087,.043,.042,.017,"#ee8620");
      b.face(-.078,.227,.122);
      b.at(.172,-.183,.16,-.15);
      b.box(0, 0, 0, .941,.591,.11,.061,cream);
      b.stroke([[-.39,.203],[0,-.067],[.39,.203]], .06,"#9686cc",.042);
      b.stroke([[-.39,-.205],[-.166,.021]],.06,"#9686cc",.035);
      b.stroke([[.39,-.205],[.166,.021]],.06,"#9686cc",.035);
      b.shape([[0,-.142],[-.132,.017],[-.119,.097],[-.061,.12],[0,.071],[.061,.12],[.119,.097],[.132,.017]],0,0,.081,berry);
      break;
  }
  return b.finish(material);
}

// The shader only shades the interior circle. A soft spiral and a travelling
// glint stay behind the emblem and never cover neighboring scenery.
function magic(dark, light) {
  return new THREE.ShaderMaterial({
    uniforms: {
      low: { value: new THREE.Color(dark) },
      high: { value: new THREE.Color(light) },
      clock: { value: 0 },
      focus: { value: 0 },
    },
    vertexShader: `
      varying vec2 p;
      void main() {
        p = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform vec3 low, high;
      uniform float clock, focus;
      void main() {
        float r = length(p);
        float a = atan(p.y, p.x + .00001);
        float tide = .5 + .5 * sin(a * 3. + r * 9. - clock);
        float band = smoothstep(.49,1.,r);
        vec3 glow = mix(low*.46, high, (.12 + .72 * band) * (.44 + .56*tide));
        float rim = smoothstep(.83,1.,r);
        float sweep = pow(.5+.5*cos(a+clock*.8),5.);
        glow += (rim * (.35 + sweep*.45) + .21 * focus * band) * vec3(1.,.96,.97);
        gl_FragColor = vec4(glow,1.);
        #include <colorspace_fragment>
      }`,
  });
}

export function createGate(scene, icon, lang, x, z) {
  const [color, dark, light] = colors[icon];
  const phase = Object.keys(colors).indexOf(icon) * 2.3;
  const paint = candy();
  const gate = new THREE.Group();
  gate.name = "gate-" + icon;
  gate.position.set(x, 0, z);
  scene.add(gate);
  const base = batch();
  const step = (h, y, w, depth, shade) =>
    base.part(new THREE.CylinderGeometry(.96,1,h,24).scale(w,1,depth),shade,0,y,0);
  step(.124,.062,1.173,.625,dark);
  step(.085,.163,1.156,.602,cream);
  step(.036,.219,.989,.535,color);
  step(.018,.241,.888,.491,light);
  gate.add(base.finish(paint));

  const portal = new THREE.Group();
  portal.position.set(0,1.355,-.03);
  portal.rotation.x = -.292;
  gate.add(portal);
  const frame = batch();
  const ring = (r, tube, z, shade) => frame.part(new THREE.TorusGeometry(r,tube,7,36),shade,0,0,z);
  ring(1.093,.096,-.068,cream);
  ring(1.034,.142,0,color);
  ring(.914,.043,.063,cream);
  for (const degrees of [25, 45, 70, 110, 135, 155, 214, 326]) {
    const a = degrees * Math.PI / 180;
    frame.bead(Math.cos(a)*1.034,Math.sin(a)*1.034,.14,.045,.045,.025,light);
  }
  frame.shape(star(5,.174,.098),0,1.043,.121,sun);
  portal.add(frame.finish(paint));

  const field = magic(dark, light);
  portal.add(new THREE.Mesh(new THREE.CircleGeometry(.925,48),field));
  const symbol = emblem(icon, lang, paint);
  symbol.rotation.x = -.59;
  gate.add(symbol);

  const dots = batch();
  for (const [px,py,r] of [[-.64,.513,.077],[.55,.61,.06],[-.385,-.661,.044],[.59,-.555,.071]]) {
    dots.shape(star(4,r,r*.32),px,py,.043,cream,.014);
  }
  const glints = dots.finish(paint);
  portal.add(glints);

  function update(seconds, focused, reducedMotion) {
    const t = reducedMotion ? phase : phase + seconds;
    field.uniforms.clock.value = t * 1.32;
    field.uniforms.focus.value = focused ? 1 : 0;
    symbol.position.set(0, 1.35 + .057 * Math.sin(t * 1.96), .125);
    symbol.rotation.z = .047 * Math.sin(t * 1.53);
    symbol.scale.setScalar(focused ? 1.065 : 1);
    glints.rotation.z = .095 * Math.sin(t);
    glints.scale.setScalar(.955 + .042 * Math.sin(t * 3.46));
  }
  update(0,false,false);
  return update;
}
