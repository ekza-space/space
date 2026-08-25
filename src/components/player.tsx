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
  chatMessage?: string;
  controlsEnabled?: boolean;
  spawnPosition?: Vector3Tuple;
  fallResetY?: number;
  enableFallReset?: boolean;
  onPosition?: (position: Vector3Tuple) => void;
  onMovement?: (pose: PlayerPose) => void;
  chatScale?: number;
  nameScale?: number;
  chatOffset?: number;
  nameOffset?: number;
  avatarHeightScale?: number;
  avatarScale?: number;
  chatFont?: string;
};

export function Player({
  charPath = "",
  charName = "",
  chatMessage,
  controlsEnabled = true,
  spawnPosition = [0, 2, 0],
  fallResetY = -25,
  enableFallReset = true,
  onPosition,
  onMovement,
  chatScale,
  nameScale,
  chatOffset,
  nameOffset,
  avatarHeightScale,
  avatarScale,
  chatFont,
}: PlayerProps) {
  const hasAvatar = Boolean(charPath);

  return (
    <PlayerController
      bodyShape={hasAvatar ? DEFAULT_AVATAR_BODY : DEFAULT_FALLBACK_BODY}
      controlsEnabled={controlsEnabled}
      spawnPosition={spawnPosition}
      fallResetY={fallResetY}
      enableFallReset={enableFallReset}
      onPose={(pose) => {
        onPosition?.(pose.position);
        onMovement?.(pose);
      }}
    >
      {({ rotationY, animationState }) => (
        <>
          {hasAvatar ? (
            <Character
              key={charPath}
              rotationY={rotationY}
              charPath={charPath}
              playerName={charName}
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
            />
          ) : (
            <UserWrapper
              position={[0, 0, 0]}
              radius={FALLBACK_SPHERE_RADIUS}
              name={charName ? charName : "undefined"}
              chatMessage={chatMessage}
            />
          )}
        </>
      )}
    </PlayerController>
  );
}
