import type { PlanetAction } from "../planets/model";

export type HomeAction =
  | { op: "mine" }
  | { op: "open"; invite: string }
  | ({ invite: string } & Omit<Extract<PlanetAction, { op: "furnish" }>, "id">)
  | ({ invite: string } & Omit<Extract<PlanetAction, { op: "paint" }>, "id">);

export function homeAction(invite: string, action: PlanetAction): HomeAction | undefined {
  switch (action.op) {
    case "open": return { op: "open", invite };
    case "furnish": return { op: "furnish", invite, revision: action.revision, layout: action.layout };
    case "paint": return { op: "paint", invite, revision: action.revision, strokes: action.strokes };
  }
}

export function validInvite(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{32}$/.test(value) && value !== "0".repeat(32);
}

export function homeRoute(hash: string) {
  if (hash === "#my-space") return { kind: "mine" as const };
  if (hash === "#visit" || hash.startsWith("#visit=")) {
    const invite = hash.slice(7);
    return validInvite(invite) ? { kind: "friend" as const, invite } : { kind: "invalid" as const };
  }
  if (hash !== "#home" && !hash.startsWith("#home=")) return;
  const invite = hash.slice(6);
  return validInvite(invite) ? { kind: "visit" as const, invite } : { kind: "invalid" as const };
}

export const homeHash = (invite: string) => "#home=" + invite;
