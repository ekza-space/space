import { useEffect, useLayoutEffect } from "react";
import MathSchool from "./math/MathSchool";
import Play from "./play/Play";
import { completeRound, type LocalActivity } from "./session";

type Props = {
  game: LocalActivity;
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
  if (game === "math") return <MathSchool leave={leave} complete={() => completeRound("math")} />;
  return <Play game={game} leave={leave} complete={() => completeRound(game)} />;
}
