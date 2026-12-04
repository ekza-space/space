import type * as React from "react";
import type * as THREE from "three";
import type * as Fiber from "@react-three/fiber";

/** The only dependencies injected into an approved native protocol-1 module. */
export type ExperienceRuntime = {
  React: typeof React;
  THREE: typeof THREE;
  fiber: typeof Fiber;
};

export type SessionServices = {
  saved: unknown;
  save: (snapshot: unknown) => void;
};

export type ExperienceSession = { dispose?: () => void };
export type ExperienceDefinition = {
  createSession: (services: SessionServices) => ExperienceSession;
  Scene: React.ComponentType<{ session: ExperienceSession }>;
  Hud: React.ComponentType<{ session: ExperienceSession; onExit: () => void }>;
};
export type ExperienceFactory = (runtime: ExperienceRuntime) => ExperienceDefinition;
