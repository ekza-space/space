import { tr } from "../i18n";
import { useEffect, useState } from "react";
import type { SceneId } from "../world/types";

type SceneSelection = [SceneId, (scene: SceneId) => void];

type SceneSelectorProps = {
  activeScene: SceneId;
  onChange: (scene: SceneId) => void;
};

const SCENE_OPTIONS: Array<{ id: SceneId; label: string }> = [
  { id: "space", label: tr("Space") },
  { id: "cosmos", label: tr("Cosmos") },
  { id: "cube", label: tr("Cube") },
];

const isSceneId = (value: string | null): value is SceneId => {
  return value === "space" || value === "cosmos" || value === "cube";
};

export function useSceneSelection(defaultScene: SceneId = "space"): SceneSelection {
  const [activeScene, setActiveScene] = useState<SceneId>(() => {
    try {
      const stored = localStorage.getItem("activeScene");
      return isSceneId(stored) ? stored : defaultScene;
    } catch {
      return defaultScene;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("activeScene", activeScene);
    } catch {
      // ignore storage failures in private mode or restricted contexts
    }
  }, [activeScene]);

  return [activeScene, setActiveScene];
}

// Dropdown selector for switching 3D visualizer scenes.
// Positioning is controlled by parent (no absolute positioning here).
export default function SceneSelector({
  activeScene,
  onChange,
}: SceneSelectorProps) {
  return (
    <div
      style={{
        fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      <select
        value={activeScene}
        onChange={(event) => {
          const nextScene = event.target.value;
          if (isSceneId(nextScene)) onChange(nextScene);
        }}
        style={{
          padding: "6px 10px",
          borderRadius: 999,
          border: "1px solid rgba(255, 255, 255, 0.5)",
          backgroundColor: "rgba(0, 0, 0, 0.6)",
          color: "#fff",
          cursor: "pointer",
          fontSize: 12,
          backdropFilter: "blur(6px)",
          outline: "none",
        }}
      >
        {SCENE_OPTIONS.map((scene) => (
          <option key={scene.id} value={scene.id}>
            {scene.label}
          </option>
        ))}
      </select>
    </div>
  );
}
