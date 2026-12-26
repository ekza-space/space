import { useEffect, useLayoutEffect, useRef, useMemo, useSyncExternalStore } from "react";
import { useThree } from "@react-three/fiber";
import * as T from "three";
import { startGuide } from "./guide";
import { canvasMap } from "./kit";
import { type Academy, type Room, fmt, lessons } from "./session";

function Panel({ session: s, room }: { session: Academy; room: Room }) {
  const state = useSyncExternalStore(s.subscribe, s.snapshot);
  const piano = room === "piano" ? s.piano : null;
  const midi = useSyncExternalStore(piano?.subscribe ?? s.subscribe, () => piano?.snapshot().piece ?? -1);
  const { lesson, x, quiz, answer } = state;
  const item = lessons[lesson];
  const texture = useMemo(() => canvasMap(1536, 368), []);
  useEffect(() => () => texture.dispose(), [texture]);
  const row = useRef<Array<[string, () => void]>>([]);
  const xr = useThree((st) => st.gl.xr);
  const next = () => s.select((lesson + 1) % lessons.length);
  const leave = () => void xr.getSession()?.end();
  const status = answer === item.exercise.answer ? "Верно!" : answer !== null ? "Попробуйте ещё раз" : "";
  const question = quiz ? item.exercise.text + "   " + status : state.caption || item.talk;
  const label = piano
    ? "Инвенция № " + (midi + 1) + "   ·   " + piano.piece.title + "   ·   BWV " + piano.piece.bwv
    : question;
  const actions: Array<[string, () => void]> = piano
    ? [
        ["‹ Бах", () => piano.choose((midi + 14) % 15)],
        ["Бах ›", () => piano.choose((midi + 1) % 15)],
        ["С начала", () => piano.jump(0)],
        ["Демо / стоп", piano.demo],
        ["Лекторий", () => s.go("#academy")],
        ["Выйти", leave],
      ]
    : quiz
      ? [
          ...item.options.map((n): [string, () => void] => [fmt(n), () => s.answer(n)]),
          ["Назад", () => s.change({ quiz: false })],
          ["Дальше", next],
          ["Выйти", leave],
        ]
      : [
          ["− 0,1", () => s.move(x - 0.1)],
          ["+ 0,1", () => s.move(x + 0.1)],
          [
            "Задача",
            () => {
              s.cancelGuide?.();
              s.change({ quiz: true });
            },
          ],
          [state.caption ? "Стоп" : "Разбор", () => (state.caption ? s.cancelGuide?.() : startGuide(s))],
          ["Рояль", () => s.go("#piano")],
          ["Выйти", leave],
        ];
  row.current = actions;
  useLayoutEffect(() => {
    const c = texture.image.getContext("2d")!;
    c.fillStyle = "#101928";
    c.fillRect(0, 0, 1536, 368);
    c.textAlign = "center";
    c.font = "bold 44px sans-serif";
    c.fillStyle = "#fffbe9";
    const center = label.length > 65 ? label.indexOf(" ", Math.floor(label.length / 2) - 5) : -1;
    if (center > 0) {
      c.fillText(label.slice(0, center), 768, 83, 1470);
      c.fillText(label.slice(center + 1), 768, 143, 1470);
    } else c.fillText(label, 768, 114, 1470);
    row.current.forEach(([text], i) => {
      c.fillStyle = i === 4 ? "#f6c575" : "#244850";
      c.fillRect(13 + 252 * i, 200, 240, 133);
      c.fillStyle = i === 4 ? "#12162a" : "#fff";
      c.fillText(text, 133 + 252 * i, 282, 219);
    });
    texture.needsUpdate = true;
  }, [texture, label, x, room, quiz]);
  return (
    <mesh
      position={room === "piano" ? [0, 1.69, 0.502] : [0, 0.694, -0.794]}
      rotation={[room === "piano" ? 0 : -0.24, 0, 0]}
      userData={{
        activate: (uv: T.Vector2) => {
          if (uv.y < 0.47) row.current[Math.min(5, Math.floor(uv.x * 6))][1]();
        },
      }}
    >
      <planeGeometry args={room === "piano" ? [1.21, 0.29] : [3.8, 0.91]} />
      <meshBasicMaterial toneMapped={false} map={texture} />
    </mesh>
  );
}

export function Immersive({ session, room }: { session: Academy; room: Room }) {
  const gl = useThree((s) => s.gl),
    scene = useThree((s) => s.scene),
    camera = useThree((s) => s.camera);
  const { xr } = useSyncExternalStore(session.subscribe, session.snapshot);
  useLayoutEffect(() => {
    const engine = gl.xr;
    let live = true;
    const finish = () => {
      session.piano?.stop();
      session.change({ xr: false });
    };
    engine.addEventListener("sessionend", finish);
    session.enterVR = async () => {
      if (!navigator.xr) {
        session.change({ notice: "Для VR откройте зал в браузере шлема с WebXR через HTTPS или localhost." });
        return;
      }
      let immersive: XRSession | undefined;
      try {
        immersive = await navigator.xr.requestSession("immersive-vr");
        if (!live) {
          await immersive.end();
          return;
        }
        // Register controller slots before the first inputsourceschange event.
        engine.getController(0);
        engine.getController(1);
        engine.setReferenceSpaceType("local");
        session.change({ xr: true, notice: "" });
        await engine.setSession(immersive);
      } catch {
        if (immersive) void immersive.end().catch(() => {});
        session.change({
          xr: false,
          notice: "Сеанс VR не запущен. Проверьте подключение шлема и разрешение WebXR.",
        });
      }
    };
    return () => {
      live = false;
      session.enterVR = undefined;
      engine.removeEventListener("sessionend", finish);
      if (engine.isPresenting) void engine.getSession()?.end();
    };
  }, [session, gl]);
  useLayoutEffect(() => {
    if (!xr) return;
    const parent = camera.parent;
    const cleanup = [0, 1].map((index) => {
      const control = gl.xr.getController(index),
        ray = new T.Raycaster();
      const beam = new T.Line(
        new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(0, 0, -4)]),
        new T.LineBasicMaterial({ color: "#8cfff3", transparent: true, opacity: 0.6 }),
      );
      control.add(beam);
      const token = "xr:" + index;
      const up = () => session.piano?.release(token);
      const press = () => {
        ray.setFromXRController(control);
        const controls: T.Object3D[] = [];
        scene.traverseVisible((obj) => {
          if (obj.userData.activate || obj.userData.xrKey) controls.push(obj);
        });
        const hit = ray.intersectObjects(controls, false)[0];
        if (!hit) return;
        if (hit.object.userData.xrKey) session.piano?.press(hit.object.userData.midi, token);
        else hit.object.userData.activate(hit.uv);
      };
      control.addEventListener("selectstart", press);
      control.addEventListener("selectend", up);
      control.addEventListener("disconnected", up);
      (parent ?? scene).add(control);
      return () => {
        control.removeEventListener("selectstart", press);
        control.removeEventListener("selectend", up);
        control.removeEventListener("disconnected", up);
        up();
        control.removeFromParent();
        control.remove(beam);
        beam.geometry.dispose();
        beam.material.dispose();
      };
    });
    return () => cleanup.forEach((fn) => fn());
  }, [xr, gl, scene, session, camera]);
  return xr ? <Panel session={session} room={room} /> : null;
}
