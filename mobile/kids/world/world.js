import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import kitten from "../../../public/avatars/defaults/orbit-kitten.glb";
import { createGate } from "./gates.js";
import { createIsland } from "./island.js";
import { clampPoint, distance, doorstep, gatesFor, pathTo, spawn } from "./paths.mjs";

function dispose(group) {
  const clean = new Set();
  group.traverse(o => {
    if (o.geometry) clean.add(o.geometry);
    if (o.skeleton) clean.add(o.skeleton);
    if (o.isInstancedMesh) clean.add(o);
    for (const mat of [o.material].flat()) if (mat) {
      clean.add(mat);
      if (mat.map) clean.add(mat.map);
    }
  });
  clean.forEach(resource => resource.dispose());
  group.clear();
}

function character(scene, reduced) {
  const actor = new T.Group();
  scene.add(actor);
  const shadow = new T.Mesh(new T.CircleGeometry(.54,32),
    new T.MeshBasicMaterial({ color:0x274448, transparent:true, opacity:.21, depthWrite:false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = .056;
  actor.add(shadow);
  let live = true;
  let mixer, idle, walk;
  const ready = new GLTFLoader().parseAsync(kitten.buffer,"").then(asset => {
    if (!live) { dispose(asset.scene); return; }
    asset.scene.scale.setScalar(1.59);
    actor.add(asset.scene);
    mixer = new T.AnimationMixer(asset.scene);
    const action = name => mixer.clipAction(asset.animations.find(clip => clip.name === name));
    idle = action("idle").play();
    walk = action("run").setEffectiveWeight(0).play();
  });
  return {
    actor, ready,
    update(dt, moving, facing) {
      if (!mixer) return;
      const diff = facing - actor.rotation.y;
      actor.rotation.y += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-16 * dt));
      const w = T.MathUtils.damp(walk.weight, moving ? 1 : 0, 16, dt);
      walk.setEffectiveWeight(w);
      idle.setEffectiveWeight(1-w);
      if (!reduced || moving || w > .01) mixer.update(dt);
    },
    close() { live = false; mixer?.stopAllAction(); },
  };
}

export function mountWorld(root,{catalog, title, pick, icon, lang, openLesson, back}) {
  const canvas = document.createElement("canvas");
  const renderer = new T.WebGLRenderer({canvas, alpha:true, antialias:true, powerPreference:"low-power"});
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const events = new AbortController();
  const on = (target, type, cb) => target.addEventListener(type, cb, {signal:events.signal});
  const get = selector => root.querySelector(selector);
  const scene = new T.Scene();
  const map = new T.Group();
  const sun = new T.DirectionalLight(0xfff1de,2.2);
  sun.position.set(-5,9,5);
  scene.add(map, new T.HemisphereLight(0xfffbf4,0xb1c3ef,1.9),sun);
  const camera = new T.OrthographicCamera(-1,1,1,-1,.1,95);
  const player = character(scene,reduced);
  // Mark the point at which the skinned model has decoded and input can move it.
  root.setAttribute("aria-busy","true");
  const pos = player.actor.position;
  const guide = pick("Нажми на портал или веди котика", "Tap a portal or move the kitten", "点击传送门或移动小猫");
  root.innerHTML = `<div class="island-view"></div>
    <div class="island-tools"><button class="pill island-back">${icon("back")}${pick("Игры","Games","游戏")}</button>
    <span class="island-tip">${guide}</span></div>
    <div class="island-pad" aria-hidden="true"><div></div></div>
    <button class="pill island-enter" hidden></button>`;
  const view = get(".island-view"), pad = get(".island-pad"), enter = get(".island-enter");
  const tip = get(".island-tip");
  on(get(".island-back"),"click",back);
  view.append(canvas);
  let wide, gates, animate, width = 0, height = 0, paused = false, dead = false;
  let point = null, path = [], selected = -1, near = -1, lastGate = -1, facing = 0;
  let x = 0, z = 0, held, frame, lastTime, elapsed = 0, ready = false;
  const keys = new Set();
  const labels = catalog.map((item,i) => {
    const button = document.createElement("button");
    button.className = "island-gate";
    const tag = document.createElement("span");
    tag.textContent = title(item);
    button.append(tag);
    on(button, "click", () => {
      if (dead || paused) return;
      if (near === i) { visit(i); return; }
      path = pathTo(pos, gates[i], wide);
      selected = i;
      point = null;
      lastGate = -1;
      tip.textContent = title(item);
    });
    view.append(button);
    return button;
  });
  const vector = new T.Vector3();
  function project(p) {
    vector.set(p.x,2.75,p.z).project(camera);
    return [(1+vector.x)*width/2, (1-vector.y)*height/2];
  }
  function layout() {
    if (dead || paused || !view.clientWidth || !view.clientHeight) return;
    width = view.clientWidth;
    height = view.clientHeight;
    const aspect = width/height;
    if (wide !== (aspect >= 1.04)) {
      wide = aspect >= 1.04;
      dispose(map);
      gates = gatesFor(wide);
      const landscape = createIsland(map,wide);
      const rings = gates.map(({x,z},i) => createGate(map,catalog[i].icon,lang,x,z));
      animate = time => {
        landscape(time,reduced);
        rings.forEach((draw,i) => draw(time, i === selected || i === near, reduced));
      };
      const start = lastGate !== -1 ? doorstep(gates[lastGate]) : spawn(wide);
      pos.set(start.x,0,start.z);
      point = null;
      if (selected !== -1) path = pathTo(pos, gates[selected], wide);
    }
    const scale = wide ? Math.max(17,11.3*aspect) : Math.max(10.6,15*aspect);
    const targetZ = wide ? .08 : .8;
    Object.assign(camera,{left:-scale/2,right:scale/2,top:scale/(2*aspect),bottom:-scale/(2*aspect)});
    camera.position.set(0,20,23+targetZ);
    camera.lookAt(0,0,targetZ);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    renderer.setPixelRatio(Math.min(2,devicePixelRatio,1400/Math.max(width,height)));
    renderer.setSize(width,height,false);
    labels.forEach((label,i)=>{
      const [left,top] = project(gates[i]);
      const radius = width/scale;
      Object.assign(label.style,{ left:left+"px", top:top+"px", width:Math.max(58,2.72*radius)+"px",
        height:Math.max(44,2.48*radius)+"px" });
    });
  }
  const resize = new ResizeObserver(layout);
  resize.observe(view);
  layout();

  function cancelRoute() {
    selected = -1;
    point = null;
    path = [];
    tip.textContent = guide;
  }
  function reset() {
    keys.clear();
    held = undefined;
    x = z = 0;
    pad.firstElementChild.style.transform = "";
    cancelRoute();
  }
  function visit(i) {
    if (paused || dead || i < 0) return;
    lastGate = i;
    const at = doorstep(gates[i]);
    pos.set(at.x,0,at.z);
    facing = player.actor.rotation.y = 0;
    reset();
    openLesson(catalog[i]);
  }
  function stick(e) {
    if (held !== e.pointerId) return;
    const bounds = pad.getBoundingClientRect();
    const dx = e.clientX-bounds.left-bounds.width/2, dz = e.clientY-bounds.top-bounds.height/2;
    const r = bounds.width*.32;
    const size = Math.max(r,Math.hypot(dx,dz));
    x = dx/size;
    z = dz/size;
    pad.firstElementChild.style.transform = "translate(" + x*r + "px," + z*r + "px)";
  }
  on(pad,"pointerdown",e => {
    if (held !== undefined) return;
    cancelRoute();
    held = e.pointerId;
    pad.setPointerCapture(held);
    stick(e);
  });
  on(pad,"pointermove",stick);
  for (const event of ["pointerup","pointercancel","lostpointercapture"]) {
    on(pad,event,e => { if (held === e.pointerId) reset(); });
  }
  on(canvas,"click",e => {
    const r = canvas.getBoundingClientRect();
    vector.set(2*(e.clientX-r.left)/width-1, 1-2*(e.clientY-r.top)/height, 0).unproject(camera);
    const dir = camera.getWorldDirection(new T.Vector3());
    vector.addScaledVector(dir,-vector.y/dir.y);
    cancelRoute();
    point = clampPoint(vector,wide);
  });
  on(enter,"click",() => visit(near));
  const controls = ["ArrowUp","ArrowLeft","ArrowRight","ArrowDown","KeyW","KeyA","KeyS","KeyD"];
  on(window,"keydown",e=>{
    if (paused || !ready || !controls.includes(e.code)) return;
    e.preventDefault();
    cancelRoute();
    keys.add(e.code);
  });
  on(window,"keyup",e=>keys.delete(e.code));
  on(window,"blur",reset);
  on(canvas,"webglcontextlost",e=>{ e.preventDefault(); if (!dead && !paused) back(); });
  function tick(now) {
    if (dead || paused || document.hidden) return;
    frame = requestAnimationFrame(tick);
    if (lastTime && now-lastTime < 30) return;
    const dt = lastTime ? Math.min((now-lastTime)/1000,.065) : .016;
    lastTime = now;
    elapsed += dt;
    const has = (a,b) => Number(keys.has(a) || keys.has(b));
    let dx = x + has("KeyD","ArrowRight") - has("KeyA","ArrowLeft");
    let dz = z + has("KeyS","ArrowDown") - has("KeyW","ArrowUp");
    let stride = dt * 4.65;
    const target = ready ? (path[0] ?? point) : null;
    if (target) {
      dx = target.x-pos.x;
      dz = target.z-pos.z;
      const d = Math.hypot(dx,dz);
      if (d < .09) {
        path.shift();
        point = null;
        if (!path.length && selected !== -1) { visit(selected); return; }
      }
      stride = Math.min(d,stride);
    }
    const len = Math.hypot(dx,dz);
    const moving = ready && len > .08;
    if (moving) {
      facing = Math.atan2(dx,dz);
      const next = clampPoint({x:pos.x+stride*dx/len,z:pos.z+stride*dz/len},wide);
      pos.set(next.x,0,next.z);
      if (lastGate !== -1 && distance(pos,gates[lastGate]) > 1.9) lastGate = -1;
    }
    near = gates.findIndex(gate=>distance(pos,gate)<1.86);
    if (near !== -1 && selected === -1 && ready) {
      if (lastGate !== near && distance(pos,gates[near]) < .66) { visit(near); return; }
      if (enter.hidden || enter.dataset.game !== catalog[near].id) {
        enter.innerHTML = icon("play") + title(catalog[near]);
        enter.dataset.game = catalog[near].id;
        enter.hidden = false;
      }
    } else enter.hidden = true;
    labels.forEach((label,i) => label.classList.toggle("target",i === selected || i === near));
    player.update(dt,moving,facing);
    animate(elapsed);
    renderer.render(scene,camera);
  }
  function restart() {
    cancelAnimationFrame(frame);
    lastTime = undefined;
    if (!document.hidden && !paused && !dead) frame = requestAnimationFrame(tick);
  }
  on(document,"visibilitychange",() => { reset(); restart(); });
  player.ready.then(()=>{ if (!dead) { ready = true; root.setAttribute('aria-busy','false'); } }).catch(()=>{ if (!dead) back(); });
  restart();
  return {
    pause() { paused = true; reset(); cancelAnimationFrame(frame); },
    resume() {
      paused = false;
      if (renderer.getContext().isContextLost()) { back(); return; }
      layout();
      restart();
    },
    destroy() {
      dead = true;
      root.removeAttribute("aria-busy");
      cancelAnimationFrame(frame);
      events.abort();
      resize.disconnect();
      player.close();
      dispose(scene);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
