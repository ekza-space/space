import type { Game } from "./contract";

export function GameIcon({ game, size = 24 }: { game: Game; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke={game.accent}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={game.icon} />
    </svg>
  );
}
