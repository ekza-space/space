import { useLayoutEffect, useMemo, useRef, useSyncExternalStore, type RefObject } from "react";
import { useThree } from "@react-three/fiber";
import { OrthographicCamera, Plane, Raycaster, Vector2, Vector3, type Group } from "three";
import { lookupProp, type Placement } from "../props/catalog";
import PropModel from "../props/Model";
import type { PlanetSession } from "./session";

function Piece({ placement, selected, index }: { placement: Placement; selected: boolean; index: number }) {
  const item = lookupProp(placement.prop);
  if (!item) return null;
  const [width, , depth] = item.size;
  const rug = item.category === "Rugs";
  return (
    <group
      position={[placement.x / 4, 0, placement.z / 4]}
      rotation-y={(placement.turn * Math.PI) / 4}
      userData={{ piece: index, prop: item.id }}
    >
      {!rug && (
        <mesh rotation-x={-Math.PI / 2} position-y={0.026} scale={[width * 1.12, depth * 1.13, 1]}>
          <planeGeometry />
          <shaderMaterial
            transparent
            depthWrite={false}
            vertexShader="varying vec2 p;void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}"
            fragmentShader="varying vec2 p;void main(){gl_FragColor=vec4(.02,.03,.11,.56*(1.-smoothstep(.16,.51,length(p))));}"
          />
        </mesh>
      )}
      {selected && (
        <mesh rotation-x={-Math.PI / 2} position-y={0.1} scale={[width + 0.65, depth + 0.65, 1]}>
          <ringGeometry args={[0.462, 0.5, 64]} />
          <meshBasicMaterial color="#89ffe2" toneMapped={false} />
        </mesh>
      )}
      <group position-y={rug ? 0.021 : 0}>
        <PropModel item={item} />
      </group>
    </group>
  );
}

const ground = new Plane(new Vector3(0, 1, 0), 0);

function Editor({ session, items }: { session: PlanetSession; items: RefObject<Group | null> }) {
  const get = useThree((s) => s.get),
    set = useThree((s) => s.set);
  const canvas = useThree((s) => s.gl.domElement);
  const camera = useMemo(() => {
    const c = new OrthographicCamera(-10, 10, 8, -8, 0.01, 130);
    Object.assign(c, { manual: true });
    c.position.set(0, 18, 12);
    c.lookAt(0, 0.85, -1);
    c.updateMatrixWorld();
    return c;
  }, []);
  useLayoutEffect(() => {
    const normal = get().camera;
    set({ camera });
    const view = document.querySelector(".pf-viewport");
    function frame() {
      const rect = canvas.getBoundingClientRect();
      const box = view?.getBoundingClientRect() ?? rect;
      const zoom = Math.min(box.width / 20, box.height / 10.6);
      if (!zoom) return;
      const x = box.left + box.width / 2 - rect.left,
        y = box.top + box.height / 2 - rect.top;
      camera.left = -x / zoom;
      camera.right = (rect.width - x) / zoom;
      camera.top = y / zoom;
      camera.bottom = -(rect.height - y) / zoom;
      camera.updateProjectionMatrix();
    }
    frame();
    const observer = new ResizeObserver(frame);
    observer.observe(canvas);
    if (view) observer.observe(view);
    const ray = new Raycaster(),
      ndc = new Vector2(),
      point = new Vector3();
    function floor(e: PointerEvent) {
      const rect = canvas.getBoundingClientRect();
      ndc.set((2 * (e.clientX - rect.left)) / rect.width - 1, 1 - (2 * (e.clientY - rect.top)) / rect.height);
      ray.setFromCamera(ndc, camera);
      return ray.ray.intersectPlane(ground, point);
    }
    let drag: { pointer: number; x: number; z: number; start: boolean } | undefined;
    function down(e: PointerEvent) {
      if (drag || e.button !== 0 || !items.current || !floor(e)) return;
      const draft = session.snapshot().draft;
      if (!draft) return;
      const hit = ray.intersectObject(items.current, true)[0];
      let node = hit?.object;
      while (node && node.parent && node.parent !== items.current) node = node.parent;
      const selected = node?.userData.piece;
      if (typeof selected === "number" && draft.objects[selected]) {
        session.select(selected);
        const item = draft.objects[selected];
        drag = { pointer: e.pointerId, x: item.x / 4 - point.x, z: item.z / 4 - point.z, start: true };
      } else if (Math.abs(point.x) <= 9 && point.z >= -4.5 && point.z <= 2.75 && draft.selected >= 0) {
        const moved = session.move(point.x, point.z, true);
        drag = { pointer: e.pointerId, x: 0, z: 0, start: !moved };
      } else return;
      canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
    }
    function move(e: PointerEvent) {
      if (drag?.pointer !== e.pointerId || !floor(e)) return;
      if (session.move(point.x + drag.x, point.z + drag.z, drag.start)) drag.start = false;
    }
    function up(e: PointerEvent) {
      if (drag?.pointer === e.pointerId) drag = undefined;
    }
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("lostpointercapture", up);
    return () => {
      observer.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("lostpointercapture", up);
      set({ camera: normal });
    };
  }, [camera, canvas, get, set, items, session]);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.019, -0.875]}>
      <planeGeometry args={[18, 7.25]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        vertexShader="varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}"
        fragmentShader="varying vec2 v; void main(){
        vec2 p=v*vec2(18.,7.25);
        vec2 d=abs(fract(p-.5)-.5)/fwidth(p);
        float grid=1.-min(min(d.x,d.y),1.);
        gl_FragColor=vec4(.29,.59,.88,.18+.28*grid);
      }"
      />
    </mesh>
  );
}

export default function Furniture({ session }: { session: PlanetSession }) {
  const { draft, layout } = useSyncExternalStore(session.subscribe, session.snapshot);
  const items = useRef<Group>(null);
  return (
    <>
      {draft && <Editor session={session} items={items} />}
      <group ref={items} name="Room furniture">
        {(draft?.objects ?? layout).map((placement, i) => (
          <Piece
            key={i + "-" + placement.prop}
            placement={placement}
            index={i}
            selected={draft?.selected === i}
          />
        ))}
      </group>
    </>
  );
}
