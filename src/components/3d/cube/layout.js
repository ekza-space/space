import * as THREE from "three";

export function pointOnSphere(id, slots, radius) {
  // Fibonacci sphere distribution
  const offset = 2 / slots;
  const increment = Math.PI * (3 - Math.sqrt(5));

  // Distribute ids from top (north pole) to bottom (south pole)
  // so id 1 starts near +Y and increases downward.
  const y = 1 - offset * (id - 0.5);
  const r = Math.sqrt(1 - y * y);
  const phi = ((id - 1) % slots) * increment;

  const x = Math.cos(phi) * r;
  const z = Math.sin(phi) * r;

  return [x * radius, y * radius, z * radius];
}

export function pointInSphere(id, radius) {
  // Simple pseudo-random position inside sphere using id as seed-ish
  const rng = new THREE.MathUtils.seededRandom(id);
  const u = rng();
  const v = rng();
  const w = rng();

  const theta = u * 2 * Math.PI;
  const phi = Math.acos(2 * v - 1);
  const r = radius * Math.cbrt(w);

  const sinPhi = Math.sin(phi);
  const x = r * sinPhi * Math.cos(theta);
  const y = r * sinPhi * Math.sin(theta);
  const z = r * Math.cos(phi);

  return [x, y, z];
}

