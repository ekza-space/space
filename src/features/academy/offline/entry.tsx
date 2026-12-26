import { LanguagePicker } from "../../../i18n/LanguagePicker";
import { tr } from "../../../i18n";
import { createRoot } from "react-dom/client";
import { useEffect, useState, Suspense } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { ORBIT_AVATAR } from "../../avatar/defaultAvatars";
import model from "../../../../public/avatars/defaults/orbit.glb";
import chess from "../../../../mobile/offline/chess.jpg";
import piano from "../../../../mobile/offline/piano.jpg";
import academy from "../../../../mobile/offline/academy.jpg";
import { academyRoom } from "../session";
import { localWorlds } from "./progress";
import Hud from "../Hud";
import World from "../World";
import "./offline.css";

document.title = "Ekza Space · " + tr("Мои миры");
ORBIT_AVATAR.url = model;
let storage: Storage | undefined;
try {
  storage = window.localStorage;
} catch {
  /* session only */
}
const session = localWorlds(storage);
const room = () => academyRoom("1", location.hash);
session.go = (hash) => {
  location.hash = hash;
};
const cards = [
  ["chess", tr("Шахматы"), tr("5 задач · игра вдвоём"), chess],
  ["piano", tr("Рояль"), tr("15 инвенций Баха"), piano],
  ["academy", tr("Лекторий"), tr("Матанализ и игра «Перехват»"), academy],
];

// A standalone copy opens a shelf. Installed apps start directly from their
// native library and observe #home to dismiss the isolated local WebView.
function Shelf() {
  return (
    <main className="local-home">
      <div>
        <div className="local-brand">
          <svg
            width="26"
            height="27"
            viewBox="0 0 32 32"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          >
            <circle cx="16" cy="6" r="3" />
            <path d="M5 22a11 11 0 0 1 22 0M12 28v-8a4 4 0 0 1 8 0v8" />
          </svg>{" "}
          EKZA SPACE <LanguagePicker />
        </div>
        <h1>{tr("Мои миры")}</h1>
        <p>{tr("Можно играть без интернета")}</p>
        <section>
          {cards.map(([id, name, detail, image]) => (
            <button key={id} onClick={() => session.go("#" + id)}>
              <img alt="" src={image} />
              <span>
                <b>{name}</b>
                <small>{detail}</small>
              </span>
              <i>›</i>
            </button>
          ))}
        </section>
      </div>
    </main>
  );
}
function FirstFrame({ onReady }: { onReady: () => void }) {
  useFrame(({ gl, invalidate }) => {
    if (gl.info.render.calls > 0) onReady();
    else invalidate();
  });
  return null;
}
function App() {
  const [current, update] = useState(room);
  const [drawn, ready] = useState(false);
  useEffect(() => {
    const change = () => {
      if (!room()) ready(false);
      update(room());
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  if (!current) return <Shelf />;
  return (
    <div className="local-scene">
      {/* The chess table is static between turns. Let the GPU sleep while players think. */}
      <Canvas
        frameloop={current === "chess" || current === "museum" ? "demand" : "always"}
        dpr={[1, 1.35]}
        fallback={<p>{tr("Для этого мира нужна поддержка WebGL 2.")}</p>}
      >
        <Suspense fallback={null}>
          <World session={session} room={current} avatar={model} />
          {!drawn && <FirstFrame onReady={() => ready(true)} />}
        </Suspense>
      </Canvas>
      {!drawn && (
        <div className="local-opening" role="status">
          {tr("Открываем мир…")}
        </div>
      )}
      <Hud session={session} room={current} enabled leave={() => session.go("#home")} />
    </div>
  );
}
createRoot(document.getElementById("app")!).render(<App />);
