import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import DefaultAvatarPicker, { type AvatarTab } from "./DefaultAvatarPicker";
import type { usePurchasedAvatar } from "./usePurchasedAvatar";

type Props = {
  passport?: ReturnType<typeof usePurchasedAvatar>;
  current: string;
};

export default function AvatarPickerButton({ passport, current }: Props) {
  const { search } = useLocation();
  const [tab, setTab] = useState<AvatarTab>();
  const hasPassport = Boolean(passport);
  useEffect(() => {
    if (hasPassport && new URLSearchParams(search).has("passportAvatar")) setTab("Purchased");
  }, [search, hasPassport]);

  return (
    <>
      <button
        type="button"
        onClick={() => setTab("Ekza Hub")}
        aria-haspopup="dialog"
        aria-expanded={Boolean(tab)}
        className="fixed right-[calc(env(safe-area-inset-right)+12px)] top-[calc(env(safe-area-inset-top)+5rem)] z-[8950] min-h-[44px] rounded-lg border border-cyan-300/30 bg-black/85 px-4 py-2 text-sm text-white hover:border-cyan-200"
      >
        Avatars
      </button>
      {tab && <DefaultAvatarPicker
        tab={tab === "Purchased" && !passport ? "Ekza Hub" : tab}
        onTab={setTab}
        current={current}
        passport={passport}
        onClose={() => setTab(undefined)}
      />}
    </>
  );
}
