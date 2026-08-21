import { useState } from "react";
import DefaultAvatarPicker from "./DefaultAvatarPicker";

/**
 * Self-contained "Avatar" button + modal: owns its own open state so it can
 * be dropped next to any other control (desktop header row, mobile menu,
 * a scene corner) without threading picker state through parent components.
 */
export default function AvatarPickerButton({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          className ||
          "rounded-lg border border-gray-800 bg-black/30 px-3 py-2 text-xs font-semibold text-white/80 transition-colors hover:bg-black/50 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/30"
        }
      >
        Avatar
      </button>
      <DefaultAvatarPicker open={open} onClose={() => setOpen(false)} />
    </>
  );
}
