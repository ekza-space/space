import { tr } from "../../i18n";
import type { RoomLocationPreset } from "./locationPresets";

export const STARTER_COURSE: RoomLocationPreset = {
  id: "first-jump",
  label: tr("First Jump"),
  description: tr("Jump onto the blue step, turn left at the wall and reach the gold platform."),
  state: {
    version: 3,
    environmentId: "studio-grid",
    objects: [
      {
        id: "start", kind: "cube", label: tr("Start"), physics: "spawn", color: "#059669",
        position: [8, 0, -4], rotation: [0, 0, 0], scale: [8, 1, 8],
      },
      {
        id: "step", kind: "cube", label: tr("Step"), physics: "solid", color: "#0284c7",
        position: [3, 0.9, -11], rotation: [0, 0, 0], scale: [12, 1, 6],
      },
      {
        id: "wall", kind: "cube", label: tr("Wall"), physics: "solid", color: "#475569",
        position: [3, 3, -12], rotation: [0, Math.PI / 2, 0], scale: [0.5, 5, 16],
      },
      {
        id: "finish", kind: "cube", label: tr("Finish"), physics: "solid", color: "#eab308",
        position: [-8, 1.8, -8], rotation: [0, 0, 0], scale: [6, 1, 8],
      },
    ],
  },
};
