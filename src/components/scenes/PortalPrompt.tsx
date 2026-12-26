import { tr } from "../../i18n";
import { useEffect, useRef } from "react";

export type Portal = { url: URL; newTab: boolean };

export function PortalPrompt({ portal, dismiss }: { portal: Portal; dismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  const external = portal.url.origin !== location.origin;
  return (
    <dialog
      ref={dialog}
      aria-modal="true"
      aria-labelledby="portal-title"
      className="m-auto w-[min(90vw,22rem)] rounded-2xl border border-white/20 bg-[#101021] p-5 text-white shadow-xl backdrop:bg-black/70"
      onCancel={dismiss}
    >
      <h2 id="portal-title" className="text-lg font-semibold">
        {external ? tr("Open an external site?") : tr("Follow this portal?")}
      </h2>
      <p className="my-4 break-all text-cyan-200" dir="ltr">{portal.url.host}</p>
      <div className="flex justify-end gap-3 text-sm font-semibold">
        <button type="button" className="rounded-lg bg-white/10 px-4 py-3" onClick={dismiss}>
          {tr("Stay here")}
        </button>
        <a
          href={portal.url.href}
          target={portal.newTab ? "_blank" : "_self"}
          rel="noopener noreferrer"
          className="rounded-lg bg-cyan-300 px-4 py-3 text-black"
          onClick={dismiss}
        >
          {tr("Open link")}
        </a>
      </div>
    </dialog>
  );
}
