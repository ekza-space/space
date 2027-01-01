import { useEffect, useLayoutEffect } from "react";
import Play from "./play/Play";
import { completeRound, type LocalActivity } from "./session";

type Props = {
  game: Exclude<LocalActivity, "math">;
  leave: () => void;
  report: (phase: "ready" | "loading") => void;
};

export default function Activity({ game, leave, report }: Props) {
  useLayoutEffect(() => {
    report("ready");
    return () => report("loading");
  }, [report]);
  useEffect(() => {
    const back = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.repeat) leave();
    };
    window.addEventListener("keydown", back);
    return () => window.removeEventListener("keydown", back);
  }, [leave]);
  return <Play game={game} leave={leave} complete={() => completeRound(game)} />;
}
