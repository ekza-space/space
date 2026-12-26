import { tr } from "../../i18n";
import { useEffect, useState } from "react";

type Panel = typeof import("./RoomDesignerPanel").default;

// A request can outlive both the room and its edit grant. Never enable
// shortcuts or object transforms until the panel actually loads.
export function useBuilderPanel(requested: boolean) {
  const [Panel, setPanel] = useState<Panel | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!requested) {
      setFailed(false);
      return;
    }
    if (Panel) return;
    let active = true;
    import("./RoomDesignerPanel").then(
      module => { if (active) setPanel(() => module.default); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [requested, Panel]);

  return { Panel, failed };
}

export function BuilderLoadNotice({ failed, onClose }: { failed: boolean; onClose: () => void }) {
  return (
    <div className="fixed right-4 top-24 z-[2100] w-[min(320px,calc(100vw-2rem))] rounded-xl border border-white/15 bg-black/90 p-4 text-sm text-white">
      <div role={failed ? "alert" : "status"} className="font-semibold">
        {failed ? tr("Room Builder is unavailable") : tr("Loading Room Builder…")}
      </div>
      {failed && <p className="mt-2 text-white/75">{tr("Check your connection. If this continues, reload the page after saving your work.")}</p>}
      <button type="button" onClick={onClose} className="mt-3 min-h-[44px] rounded-lg bg-cyan-400 px-4 font-semibold text-black">
        {tr("Back to world")}
      </button>
    </div>
  );
}
