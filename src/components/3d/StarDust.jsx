import React from "react";
import { Stars } from "@react-three/drei";

// Lightweight star field to overlay on any scene.
// Accepts optional overrides to tune look per scene.
export default function StarDust(props) {
  return (
    <Stars
      radius={100}
      depth={50}
      count={5000}
      factor={4}
      saturation={0}
      fade
      speed={0.2}
      {...props}
    />
  );
}

