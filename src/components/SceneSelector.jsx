import React, { useState, useEffect } from "react";

export function useSceneSelection(defaultScene = "space") {
  const [activeScene, setActiveScene] = useState(() => {
    try {
      const stored = localStorage.getItem("activeScene");
      return stored || defaultScene;
    } catch (e) {
      return defaultScene;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("activeScene", activeScene);
    } catch (e) {
      // ignore
    }
  }, [activeScene]);

  return [activeScene, setActiveScene];
}

// Dropdown selector for switching 3D visualizer scenes.
// Positioning is controlled by parent (no absolute positioning here).
export default function SceneSelector({ activeScene, onChange }) {
  return (
    <div
      style={{
        fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      <select
        value={activeScene}
        onChange={(e) => onChange(e.target.value)}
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
        <option value="space">Space</option>
        <option value="cosmos">Cosmos</option>
        <option value="cube">Cube</option>
      </select>
    </div>
  );
}

