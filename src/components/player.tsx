import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group, Vector3 } from "three";
import { Character, UserWrapper } from "./character";
import {
  DEFAULT_AVATAR_BODY,
  DEFAULT_FALLBACK_BODY,
  PlayerController,
  playerBodyGroundDistance,
} from "../engine/player";
import type { PlayerPose, Vector3Tuple } from "../engine/types";

const AVATAR_GROUND_OFFSET = playerBodyGroundDistance(DEFAULT_AVATAR_BODY);
const FALLBACK_SPHERE_RADIUS = DEFAULT_FALLBACK_BODY.radius;

type PlayerProps = {
  charPath?: string;
  charName?: string;
  onProfile?: () => void;
  chatMessage?: string;
  controlsEnabled?: boolean;
  firstPerson?: boolean;
  spawnPosition?: Vector3Tuple;
  spawnYaw?: number;
  speed?: number;
  respawnRequest?: number;
  fallResetY?: number;
  enableFallReset?: boolean;
  /** Visual anchor for cameras and shadows. Physics and networking use the unfiltered pose. */
  followTarget?: Vector3;
  onPosition?: (position: Vector3Tuple) => void;
  onMovement?: (pose: PlayerPose) => void;
  chatScale?: number;
  nameScale?: number;
  chatOffset?: number;
  nameOffset?: number;
  avatarHeightScale?: number;
  avatarScale?: number;
  chatFont?: string;
  onAvatarLoadingChange?: (loading: boolean) => void;
  strictAvatar?: boolean;
  onAvatarReady?: (url: string) => void;
  onAvatarRenderError?: (url: string) => void;
};

export function Player({
  charPath = "",
  charName = "",
  onProfile,
  chatMessage,
  controlsEnabled = true,
  firstPerson = false,
  spawnPosition = [0, 2, 0],
  respawnRequest,
  spawnYaw,
  speed,
  fallResetY = -25,
  enableFallReset = true,
  followTarget,
  onPosition,
  onMovement,
  chatScale,
  nameScale,
  chatOffset,
  nameOffset,
  avatarHeightScale,
  avatarScale,
  chatFont,
  onAvatarLoadingChange,
  strictAvatar = false,
  onAvatarReady,
  onAvatarRenderError,
}: PlayerProps) {
  const hasAvatar = Boolean(charPath);
  const anchor = useRef<Group>(null);
  // Space steps Rapier at -3. Read its interpolated transform before orbit
  // controls (-1), outside the avatar's animated skeleton and facing group.
  useFrame(() => {
    if (followTarget) anchor.current?.getWorldPosition(followTarget);
  }, -2);

  return (
    <PlayerController
      bodyShape={hasAvatar ? DEFAULT_AVATAR_BODY : DEFAULT_FALLBACK_BODY}
      controlsEnabled={controlsEnabled}
      spawnPosition={spawnPosition}
      respawnRequest={respawnRequest}
      spawnYaw={spawnYaw}
      speed={speed}
      fallResetY={fallResetY}
      enableFallReset={enableFallReset}
      onPose={(pose) => {
        onPosition?.(pose.position);
        onMovement?.(pose);
      }}
    >
      {({ rotationRef, animationState }) => (
        <group ref={anchor} visible={!firstPerson}>
          {hasAvatar ? (
            <Character
              rotationRef={rotationRef}
              charPath={charPath}
              playerName={charName}
              onProfile={onProfile}
              chatMessage={chatMessage}
              animationState={animationState}
              chatScale={chatScale}
              nameScale={nameScale}
              chatOffset={chatOffset}
              nameOffset={nameOffset}
              avatarHeightScale={avatarHeightScale}
              avatarScale={avatarScale}
              chatFont={chatFont}
              groundOffset={AVATAR_GROUND_OFFSET}
              onAvatarLoadingChange={onAvatarLoadingChange}
              strictAvatar={strictAvatar}
              onAvatarReady={onAvatarReady}
              onAvatarRenderError={onAvatarRenderError}
            />
          ) : strictAvatar ? null : (
            <UserWrapper
              radius={FALLBACK_SPHERE_RADIUS}
              onProfile={onProfile}
              name={charName ? charName : "undefined"}
              chatMessage={chatMessage}
            />
          )}
        </group>
      )}
    </PlayerController>
  );
}
