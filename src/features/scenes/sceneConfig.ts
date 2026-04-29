import { appConfig } from "../../config/appConfig";
import type { SceneConfig, SceneId, Vector3Tuple } from "../../world/types";

export const SCENE_CONFIG: Record<SceneId, SceneConfig> = {
  space: {
    background: "#000000",
  },
  cosmos: {
    background: "#000000",
  },
  cube: {
    background: "#000000",
  },
};

export const SPACE_KEYBOARD_MAP = [
  { name: "forward", keys: ["ArrowUp", "w", "W"] },
  { name: "backward", keys: ["ArrowDown", "s", "S"] },
  { name: "left", keys: ["ArrowLeft", "a", "A"] },
  { name: "right", keys: ["ArrowRight", "d", "D"] },
  { name: "jump", keys: ["Space"] },
];

export const SPACE_GRASS_CONFIG = {
  terrainAmplitude: 0,
  terrainMinY: 0,
  windStrength: 0.07,
  windFrequency: 0.03,
  gustAmplitude: 0.07,
  patchWidth: 80,
  position: [0, -1.7, 0] as Vector3Tuple,
};

export function getGrassInstanceBudget(lowEnd: boolean) {
  return lowEnd
    ? appConfig.performance.lowEndGrassInstances
    : appConfig.performance.grassInstances;
}
