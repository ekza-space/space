import type { ids } from "./content";

export type Stop = (typeof ids)[number];
const tau = Math.PI * 2;
const ease = (n: number) => {
  const x = Math.min(1, Math.max(0, n));
  return x * x * (3 - 2 * x);
};

// All offsets are relative to the mixed skeletal pose. Never advance the
// performance clock while walking between stops, reading or answering a question.
export function choreography(stop: Stop, elapsed: number, direct = false) {
  const period = stop === "identity" ? 11 : 8;
  const t = elapsed % period;
  const beat = ease(t / 0.62) * ease((5.5 - t) / 0.8);
  const pulse = Math.sin(t * tau);
  const pose = {
    beat,
    t,
    scan: 1,
    lift: 0,
    turn: 0,
    lean: 0,
    tilt: 0,
    gaze: 0,
    left: 0,
    right: 0,
    reach: 0,
    swing: 0,
    nod: 0,
  };
  switch (stop) {
    case "welcome":
      // The authored Hop and Hello clip handles the first greeting.
      pose.tilt = 0.16 * ease((t - 3.5) / 0.55) * ease((5.9 - t) / 0.75);
      break;
    case "identity": {
      // On entry from the bridge, first rewind the guide to the blank avatar.
      // Direct links open on Orbit. One continuous sweep reveals the new rig.
      const rewind = direct && elapsed < period ? 0 : 1 - ease(t / 0.72);
      pose.scan = rewind + ease((t - 1.65) / 1.65);
      const reveal = ease((t - 3.15) / 0.32) * ease((4.8 - t) / 0.6);
      const jump = Math.max(0, Math.min(1, (t - 3.23) / 0.68));
      pose.lift = 1.46 * jump * (1 - jump);
      pose.left = pose.right = 1.48 * reveal;
      pose.tilt = -0.22 * reveal;
      break;
    }
    case "studio": {
      // Follow the tip of a brush as it sweeps across a colour arc.
      const stroke = Math.sin((t - 0.85) * 2.45);
      pose.left = beat * (1.22 + 0.53 * stroke);
      pose.reach = 0.42 * beat;
      pose.gaze = beat * 0.56;
      pose.nod = -0.24 * stroke * beat;
      pose.tilt = beat * (0.12 + 0.12 * stroke);
      pose.swing = stroke;
      break;
    }
    case "protocol":
      pose.left = beat * (0.93 + 0.24 * Math.sin(t * 3));
      pose.right = beat * (0.93 - 0.24 * Math.sin(t * 3));
      pose.reach = 0.58 * beat;
      pose.gaze = -0.43 * beat * Math.cos(Math.min(t, 3.8) * 2.1);
      pose.nod = 0.25 * beat;
      break;
    case "compute":
      pose.right = beat * (1.21 + 0.13 * pulse);
      pose.left = beat * 0.57;
      pose.reach = 0.55 * beat;
      pose.tilt = -0.25 * beat;
      pose.nod = 0.1 * pulse * beat;
      break;
    case "omoba": {
      const windup = ease((t - 0.72) / 0.85);
      const strike = ease((t - 1.57) / 0.34);
      const recover = ease((t - 2.15) / 1.12);
      pose.swing = windup - 2 * strike + recover;
      pose.turn = beat * (0.22 - 0.68 * pose.swing);
      pose.left = beat * (1.07 + 0.62 * pose.swing);
      pose.right = beat * (0.63 - 0.43 * pose.swing);
      pose.reach = beat * (0.55 + 0.62 * (strike - recover));
      pose.lean = 0.24 * (strike - recover);
      pose.gaze = -0.58 * pose.turn;
      break;
    }
    case "community":
      pose.left = pose.right = beat * (1.06 + 0.12 * pulse);
      pose.reach = 1.22 * beat;
      pose.tilt = 0.27 * beat * Math.sin(2.4 * t);
      pose.nod = 0.19 * beat;
      break;
    case "github":
      pose.left = beat * (1.02 + 0.18 * pulse);
      pose.right = beat * (1.02 - 0.18 * pulse);
      pose.reach = beat * (1.22 - 0.74 * ease((t - 1) / 0.72));
      pose.nod = beat * (0.23 + 0.055 * pulse);
      break;
    case "space": {
      const invite = ease(t / 1.25) * ease((4.28 - t) / 1.1);
      pose.turn = 1.39 * invite;
      pose.gaze = -0.56 * invite;
      pose.left = 1.35 * invite;
      pose.right = beat * (1.27 + 0.37 * Math.sin(t * 5.5));
      pose.reach = 0.48 * beat;
      pose.tilt = -0.14 * beat;
      break;
    }
  }
  return pose;
}
export type Pose = ReturnType<typeof choreography>;
