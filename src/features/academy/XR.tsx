import { tr } from "../../i18n";
import { useEffect, useLayoutEffect, useRef, useMemo, useSyncExternalStore } from "react";
import { useThree } from "@react-three/fiber";
import * as T from "three";
import type { Match } from "./chess/match";
import type { Study } from "./chess/study";
import { startGuide } from "./guide";
import { canvasMap } from "./kit";
import { type Academy, type Room, fmt, lessons, nextLesson } from "./session";

type Action = [string, () => void];

function boardControls(chess: Study): Action[] {
  const { mode, ply, playing, hint, promotion } = chess.snapshot();
  if (promotion)
    return [
      [tr("Ферзь"), () => chess.pick(promotion, "q")],
      [tr("Ладья"), () => chess.pick(promotion, "r")],
      [tr("Слон"), () => chess.pick(promotion, "b")],
      [tr("Конь"), () => chess.pick(promotion, "n")],
      [tr("К партии"), () => chess.seek(ply)],
    ];
  if (mode === "replay")
    return [
      [tr("‹ Ход"), () => chess.seek(ply - 1)],
      [tr("Ход ›"), () => chess.seek(ply + 1)],
      [playing ? tr("Пауза") : tr("Авто"), chess.autoplay],
      [chess.next ? tr("Угадать") : tr("Сначала"), chess.next ? chess.guess : () => chess.seek(0)],
      [tr("Задача"), chess.another],
    ];
  const guessing = mode === "guess" || mode === "found";
  return [
    ...(chess.canPick
      ? [[hint === 2 ? tr("Скрыть") : hint ? tr("Показать") : tr("Намёк"), chess.clue] as Action]
      : []),
    [guessing ? tr("К партии") : tr("Партия"), () => chess.seek(guessing ? ply : 0)],
    [tr("Поворот"), chess.flip],
    [tr("Дальше"), chess.another],
  ];
}

function matchControls(match: Match): Action[] {
  const { view, promotion, status, result, table } = match.snapshot();
  if (promotion)
    return [
      [tr("Ферзь"), () => match.pick(promotion, "q")],
      [tr("Ладья"), () => match.pick(promotion, "r")],
      [tr("Слон"), () => match.pick(promotion, "b")],
      [tr("Конь"), () => match.pick(promotion, "n")],
    ];
  if (view === "lobby")
    return [
      ...(status === "offline" ? [[tr("Повтор"), match.enter] as Action] : []),
      [tr("Вдвоём"), match.local],
      [tr("Задачи"), match.toStudy],
    ];
  return [
    [tr("Поворот"), match.flip],
    ...(view === "local" && result ? [[tr("Реванш"), match.local] as Action] : []),
    [
      view === "local" ? tr("Задачи") : view === "seat" && table?.black && !result ? tr("Сдаться") : tr("В зал"),
      match.leave,
    ],
  ];
}

function Panel({ session: s, room }: { session: Academy; room: Room }) {
  const state = useSyncExternalStore(s.subscribe, s.snapshot);
  const piano = room === "piano" ? s.piano : null;
  const chess = room === "chess" ? s.chess : null;
  const duel = room === "chess" ? s.match : undefined;
  const game = useSyncExternalStore(duel?.subscribe ?? s.subscribe, () => duel?.snapshot() ?? null);
  const multiplayer = !!duel && game?.view !== "study";
  const lobby = game?.view === "lobby";
  const board = useSyncExternalStore(chess?.subscribe ?? s.subscribe, () => chess?.snapshot() ?? null);
  const midi = useSyncExternalStore(piano?.subscribe ?? s.subscribe, () => piano?.snapshot().piece ?? -1);
  const { lesson, x, quiz, answer } = state;
  const item = lessons[lesson];
  const texture = useMemo(() => canvasMap(1536, 368), []);
  useEffect(() => () => texture.dispose(), [texture]);
  const row = useRef<Array<[string, () => void]>>([]);
  const xr = useThree((st) => st.gl.xr);
  const next = () => s.select(nextLesson(lesson));
  const leave = () => void xr.getSession()?.end();
  const status = answer === item.exercise.answer ? tr("Верно!") : answer !== null ? tr("Попробуйте ещё раз") : "";
  const question = quiz ? item.exercise.text + "   " + status : state.caption || item.talk;
  const player = board && chess?.canPick ? tr("Ход") + " " + chess.turn + " · " : "";
  const label = multiplayer
    ? duel.instruction
    : chess
      ? player + chess.instruction
      : piano
        ? midi < 0
          ? piano.piece.title
          : tr("Инвенция №") + " " + (midi + 1) + "   ·   " + piano.piece.title + "   ·   BWV " + piano.piece.bwv
        : question;
  const actions: Action[] = multiplayer
    ? [...matchControls(duel), [tr("Выйти"), leave]]
    : chess
      ? [
          ...boardControls(chess),
          ...(duel ? [[tr("Вдвоём"), duel.local] as Action] : []),
          ...(duel && s.connectClub ? [[tr("Клуб"), duel.toClub] as Action] : []),
          [tr("Лекторий"), () => s.go("#academy")],
          [tr("Рояль"), () => s.go("#piano")],
          [tr("Выйти"), leave],
        ]
      : piano
        ? [
            [tr("‹ Бах"), () => piano.choose((midi + 14) % 15)],
            [tr("Бах ›"), () => piano.choose((midi + 1) % 15)],
            [tr("С начала"), piano.restart],
            [tr("Демо / стоп"), piano.demo],
            [tr("Шахматы"), s.toChess],
            [tr("Лекторий"), () => s.go("#academy")],
            [tr("Выйти"), leave],
          ]
        : quiz
          ? [
              ...item.options.map((n): [string, () => void] => [fmt(n), () => s.answer(n)]),
              [tr("Назад"), () => s.change({ quiz: false })],
              [tr("Дальше"), next],
              [tr("Выйти"), leave],
            ]
          : [
              ["− " + fmt(item.step), () => s.move(x - item.step)],
              ["+ " + fmt(item.step), () => s.move(x + item.step)],
              [
                tr("Задача"),
                () => {
                  s.cancelGuide?.();
                  s.change({ quiz: true });
                },
              ],
              [
                state.caption ? tr("Стоп") : tr("Разбор"),
                () => (state.caption ? s.cancelGuide?.() : startGuide(s)),
              ],
              [tr("Шахматы"), s.toChess],
              [tr("Рояль"), () => s.go("#piano")],
              [tr("Выйти"), leave],
            ];
  row.current = actions;
  const labels = actions.map(([t]) => t).join("|");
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
    const width = 1536 / row.current.length;
    row.current.forEach(([text], i) => {
      c.fillStyle = i === row.current.length - 2 ? "#f6c575" : "#244850";
      c.fillRect(7 + width * i, 200, width - 14, 133);
      c.fillStyle = i === row.current.length - 2 ? "#12162a" : "#fff";
      c.fillText(text, (i + 0.5) * width, 282, width - 27);
    });
    texture.needsUpdate = true;
  }, [texture, label, labels, x, room, quiz]);
  return (
    <mesh
      scale={lobby ? 1.44 * duel!.hallScale : 1}
      position={
        lobby
          ? [0, 2.17 * duel!.hallScale, -0.75 * duel!.hallScale]
          : chess
            ? [0, 1.295, -0.719]
            : room === "piano"
              ? [0, 1.69, 0.502]
              : [0, 0.694, -0.794]
      }
      rotation={[chess ? -0.1 : room === "piano" ? 0 : -0.24, 0, 0]}
      userData={{
        activate: (uv: T.Vector2) => {
          if (uv.y < 0.47)
            row.current[Math.min(row.current.length - 1, Math.floor(uv.x * row.current.length))][1]();
        },
      }}
    >
      <planeGeometry args={chess ? [1.67, 0.4] : room === "piano" ? [1.21, 0.29] : [3.8, 0.91]} />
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
      session.chess?.pause();
      session.change({ xr: false });
    };
    engine.addEventListener("sessionend", finish);
    session.enterVR = async () => {
      if (!navigator.xr) {
        session.change({ notice: tr("Для VR откройте зал в браузере шлема с WebXR через HTTPS или localhost.") });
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
          notice: tr("Сеанс VR не запущен. Проверьте подключение шлема и разрешение WebXR."),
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
