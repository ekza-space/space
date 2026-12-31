import { tr } from "../../i18n";
import { useEffect, useState } from "react";
import { requestPropLibrary, useEkza } from "../ekza/store";
import { canPlace, props } from "./catalog";
import "./store.css";

const localHub = import.meta.env.VITE_SPACE_PROP_HUB;
const hub =
  localHub && /^http:\/\/127\.0\.0\.1:\d+$/.test(localHub) && location.hostname === "127.0.0.1"
    ? localHub
    : "https://hub.ekza.io";
const hasPaid = props.some((p) => p.priceMinor > 0);
export default function PropStore({
  onPlace,
  disabled = false,
  compact = false,
}: {
  onPlace: (id: string) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const { account, connected } = useEkza();
  const [licenses, setLicenses] = useState<{ account: typeof account; ids: string[] }>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    setLicenses(undefined);
    if (hasPaid && account && connected)
      requestPropLibrary()
        .then((ids) => {
          if (!cancelled) setLicenses({ account, ids });
        })
        .catch(() => {
          if (!cancelled) setFailed(true);
        });
    return () => {
      cancelled = true;
    };
  }, [account, connected, attempt]);
  const owned = account && connected && licenses?.account === account ? licenses.ids : [];
  return (
    <section className="prop-shop" data-compact={compact} aria-label={tr("Ekza Hub props")}>
      <div className="prop-heading">
        <strong>{tr("Orbit Living")}</strong>
        <a href={hub + "/explore?type=map_prop&game=ekza-space"} target="_blank" rel="noopener noreferrer">
          {tr("Ekza Hub ↗")}
        </a>
      </div>
      {hasPaid && (!account || failed) && (
        <small>
          {!account ? (
            tr("Sign in to Ekza to use purchases.")
          ) : (
            <button onClick={() => retry((v) => v + 1)}>{tr("Check purchases again")}</button>
          )}
        </small>
      )}
      <div className="prop-shelf">
        {props.map((item) => {
          const free = item.priceMinor === 0,
            granted = canPlace(item, owned);
          const tag = free
            ? tr("Free")
            : granted
              ? tr("Owned")
              : new Intl.NumberFormat("en", { currency: item.currency, style: "currency" }).format(
                  item.priceMinor / 100,
                );
          return (
            <button
              type="button"
              key={item.id}
              disabled={disabled || !granted}
              title={item.author + " · " + item.license + " · " + item.category}
              aria-label={(granted ? (tr("Add") + " ") : (tr("Locked") + " ")) + item.title}
              onClick={() => onPlace(item.id)}
            >
              <img src={"/room-props/" + item.id + ".png"} alt="" draggable={false} />
              <span>{item.title}</span>
              <small>
                {tag}
                {free ? " · " + item.license.replace("-1.0", "") : granted ? "" : (" " + tr("· Locked"))}
              </small>
            </button>
          );
        })}
      </div>
    </section>
  );
}
