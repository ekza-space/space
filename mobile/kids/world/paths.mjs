export const gatesFor = wide => Array.from({length:6}, (_, i) =>
  wide ? { x:(i%3-1)*5, z:i < 3 ? -3 : 2.2 } : { x:i%2 ? 2.45 : -2.45, z:(Math.floor(i/2)-1)*5 });

export const doorstep = gate => ({ x:gate.x, z:gate.z+1.03 });
export const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
export const spawn = wide => ({ x:wide ? -2.3 : 0, z:wide ? 0.6 : 2.7 });

// Approach from the front using the two clear lanes between portal rows.
// A tap sent from another gate must never accidentally start the wrong game.
export function pathTo(from, gate, wide) {
  const lane = wide ? (from.x < 0 ? -2.5 : 2.5) : 0;
  const dest = doorstep(gate);
  const path = [ {x:lane,z:from.z}, {x:lane,z:dest.z}, dest ];
  if (Math.abs(from.z-dest.z)<.65 || distance(from,dest)<2) return [dest];
  return path.filter((point,i) => distance(point, i ? path[i-1] : from) > .05);
}

export function clampPoint(p, wide) {
  const a = wide ? 9 : 4.93, b = wide ? 6.1 : 8.5;
  const k = Math.max(1, Math.hypot(p.x / a, p.z / b));
  return {x:p.x/k, z:p.z/k};
}
