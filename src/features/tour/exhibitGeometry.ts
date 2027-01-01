import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Parts = [T.BufferGeometry, string][];

export function useMotion(reduced: boolean, update: (seconds: number, dt: number) => void) {
  const age = useRef(0);
  useFrame((_, delta) => {
    if (reduced) return;
    const dt = Math.min(delta, 0.06);
    age.current += dt;
    update(age.current, dt);
  });
}

// Collapse small machined details into a single draw for each material.
export function batch(parts: Parts) {
  const meshes = parts.map(([source, tint]) => {
    const geometry = source.index ? source.toNonIndexed() : source;
    const color = new T.Color(tint);
    const colors = new Float32Array(geometry.getAttribute("position").count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
    return geometry;
  });
  return mergeGeometries(meshes);
}

export function useShape(create: () => T.BufferGeometry) {
  const geometry = useMemo(create, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}
