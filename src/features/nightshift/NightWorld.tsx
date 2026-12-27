import { useLayoutEffect, useMemo } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { orbitKitten } from "./kitten";
import { KITTEN_AVATAR } from "../avatar/defaultAvatars";
import { actors } from "./actors";
import { viewModel } from "./arsenal";
import { disposeTree, haze } from "./kit";
import { yard } from "./yard";
import { freePath, start } from "./layout";
import { sunVector } from "./sky";
import type { Nightshift } from "./session";

export default function NightWorld({ session: s, enabled }: { session: Nightshift; enabled: boolean }) {
  const gl = useThree((state) => state.gl);
  const source = useLoader(GLTFLoader, KITTEN_AVATAR.url);
  const kitten = useMemo(() => orbitKitten(source), [source]);
  const dock = useMemo(yard, []);
  const flare = useMemo(() => {
    const glow = haze();
    const group = new T.Group();
    group.add(glow(0, 0, 0, 2.5, 2.5, 0.48), glow(0, 0, 0, 4, 0.059, 0.25));
    return group;
  }, []);
  const team = useMemo(actors, []);
  const view = useMemo(viewModel, []);
  const camera = useMemo(() => new T.PerspectiveCamera(64, 1, 0.056, 156), []);
  const sunlight = useMemo(() => {
    const light = new T.DirectionalLight(0xffce92, 4.55);
    light.position.set(24, 24, -43);
    const shadow = light.shadow;
    light.castShadow = true;
    const resolution = matchMedia("(hover: none)").matches ? 1024 : 2048;
    shadow.mapSize.set(resolution, resolution);
    Object.assign(shadow.camera, { left: -31, right: 31, top: 31, bottom: -31, near: 2, far: 106 });
    shadow.camera.updateProjectionMatrix();
    shadow.normalBias = 0.028;
    shadow.bias = -0.00024;
    shadow.radius = 2;
    return light;
  }, []);
  useLayoutEffect(() => {
    const shadows = gl.shadowMap;
    const tone = gl.toneMapping;
    gl.toneMapping = T.NoToneMapping;
    const { enabled, type, autoUpdate } = shadows;
    Object.assign(shadows, { enabled: true, type: T.PCFShadowMap, autoUpdate: false, needsUpdate: true });
    const refresh = () => {
      shadows.needsUpdate = true;
    };
    gl.domElement.addEventListener("webglcontextrestored", refresh);
    return () => {
      gl.domElement.removeEventListener("webglcontextrestored", refresh);
      Object.assign(shadows, { enabled, type, autoUpdate, needsUpdate: true });
      gl.toneMapping = tone;
      sunlight.shadow.dispose();
      kitten.dispose();
      disposeTree(flare);
      disposeTree(dock);
      disposeTree(team.group);
      disposeTree(view.scene);
    };
  }, [gl, sunlight, dock, team, view, flare, kitten]);
  useFrame(({ scene, size }, dt) => {
    if (enabled) s.tick(dt);
    const aspect = size.width / size.height;
    const fov = s.zoom ? 18 : s.aiming ? 46 : aspect < 1 ? 77 : 64;
    if (camera.aspect !== aspect || camera.fov !== fov) {
      camera.aspect = aspect;
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const show = !s.online && kitten.update(s, dt, aspect);
    kitten.field.visible = !s.online;
    if (show) {
      camera.position.set(start.x, 1.35, start.z);
      camera.rotation.set(aspect <= 1 ? -0.239 : -0.018, 0, 0, "YXZ");
    } else {
      camera.position.set(s.p.x, s.p.y, s.p.z);
      camera.rotation.set(s.pitch, -s.yaw, 0, "YXZ");
    }
    flare.position.copy(camera.position).addScaledVector(sunVector, 4);
    flare.visible = freePath(camera.position, sunVector) > 38;
    team.group.visible = !show || aspect > 1;
    team.update(s);
    gl.render(scene, camera);
    if (show || (!s.zoom && (!s.online || s.health > 0))) {
      if (!show) view.update(s, aspect);
      const auto = gl.autoClear;
      gl.autoClear = false;
      gl.clearDepth();
      const pass = show ? kitten.stage : view;
      gl.render(pass.scene, pass.camera);
      gl.autoClear = auto;
    }
  }, 1);
  return (
    <>
      <fog attach="fog" args={["#ebad85", 16, 91]} />
      <hemisphereLight args={[0xd5e7ff, 0xb6a189, 1.94]} />
      <directionalLight position={[-18, 10, 20]} intensity={0.85} color={0xb7d6ff} />
      <primitive object={sunlight} />
      <primitive object={dock} />
      <primitive object={flare} />
      <primitive object={team.group} />
      <primitive object={kitten.field} />
    </>
  );
}
