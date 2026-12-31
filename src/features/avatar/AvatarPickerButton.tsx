import { tr } from "../../i18n";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { WardrobeIcon as Icon } from "./WardrobeIcon";
import DefaultAvatarPicker, { type AvatarTab } from "./DefaultAvatarPicker";
import type { usePurchasedAvatar } from "./usePurchasedAvatar";

type Props = {
  passport?: ReturnType<typeof usePurchasedAvatar>;
  current: string;
  hall?: boolean;
};

export default function AvatarPickerButton({ passport, current, hall }: Props) {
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
        aria-label={tr("Avatars")}
        className={hall ? "hall-avatar" : "fixed right-[calc(env(safe-area-inset-right)+12px)] top-[calc(env(safe-area-inset-top)+5rem)] z-[8950] flex min-h-[44px] items-center gap-1.5 rounded-full border border-cyan-200/30 bg-[#101424]/95 px-3 py-2 text-xs font-semibold text-white shadow-lg hover:border-cyan-200"}
      >
        <Icon name="wardrobe" size={17} /> <span>{tr("Avatars")}</span>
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
