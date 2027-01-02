import { useEffect, useRef, useState } from "react";
import { ids, isLang, site, words, type Lang } from "./content";
import { allowedHost, entryIntent, productionHost } from "./embed";

const params = new URLSearchParams(location.search);
const requested = params.get("lang");
export const initialStop = Math.max(
  0,
  ids.findIndex((id) => id === params.get("tour"))
);
export const initialLanguage = isLang(requested) ? requested : "en";

function hostOrigin() {
  if (parent === window || params.get("embed") !== "1" || !document.referrer) return;
  return allowedHost(document.referrer, location.hostname, import.meta.env.DEV);
}
const origin = hostOrigin();
export const embedded = !!origin;
export const scrollArrival = embedded && params.get("arrival") === "scroll";
const entry = scrollArrival ? 0 : 1;
export function useArrival() {
  const [progress, set] = useState(entry);
  const [reading, read] = useState(false);
  useEffect(() => {
    function receive(e: MessageEvent) {
      if (!origin || e.source !== parent || e.origin !== origin) return;
      if (e.data?.type === "ekza:resume") read(false);
      if (scrollArrival && e.data?.type === "ekza:cross" && Number.isFinite(e.data.progress))
        set(Math.max(0, Math.min(1, e.data.progress)));
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, []);
  function story(index: number) {
    if (!origin) return window.open(site + "/?view=2d", "_top");
    read(true);
    post({ type: "ekza:story", station: ids[index] });
  }
  return { progress, reading, story };
}

export function post(data: object) {
  if (origin) parent.postMessage(data, origin);
}
// Older hosts and standalone tours keep their own native links.
let hostedEntry = false;
export function enterFromHost(lang: Lang, href: string) {
  if (!hostedEntry) return false;
  const intent = entryIntent(lang, href);
  if (!intent) return false;
  post(intent);
  return true;
}
export function classic(lang: Lang) {
  if (origin) post({ type: "ekza:2d" });
  else location.assign(site + "/?view=2d&lang=" + lang);
}
type Turn = { role: "assistant" | "user"; content: string };

export function useGuide(index: number, ready: boolean) {
  const [lang, change] = useState<Lang>(initialLanguage);
  const [history, save] = useState<Turn[]>([]);
  const [suggested, suggest] = useState(-1);
  const [available, online] = useState(false);
  const [thinking, think] = useState(false);
  const pending = useRef<{ id: string; timeout: number } | undefined>(undefined);
  function reset() {
    window.clearTimeout(pending.current?.timeout);
    pending.current = undefined;
    suggest(-1);
    think(false);
  }
  function select(next: Lang) {
    if (lang === next) return;
    change(next);
    save([]);
    reset();
    post({ type: "ekza:language", lang: next });
  }
  useEffect(() => {
    document.documentElement.lang = lang;
    function receive(event: MessageEvent) {
      if (!origin || event.source !== parent || event.origin !== origin) return;
      const data = event.data;
      if (data?.type === "ekza:host") {
        hostedEntry = productionHost(origin) && data.enterSpace === true;
        online(data.available === true);
        if (isLang(data.lang) && lang !== data.lang) {
          change(data.lang);
          save([]);
          reset();
        }
      } else if (data?.type === "ekza:answer" && pending.current && data.id === pending.current.id) {
        reset();
        const reply =
          typeof data.reply === "string" && data.reply.trim()
            ? data.reply.slice(0, 1200)
            : words[lang].offlineHint + " " + words[lang].steps[index][2];
        suggest(ids.findIndex((id) => id === data.station));
        save((h) => [...h, { role: "assistant" as const, content: reply }].slice(-24));
      }
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [lang, index]);
  useEffect(() => {
    if (ready) post({ type: "ekza:ready" });
  }, [ready]);
  useEffect(() => () => window.clearTimeout(pending.current?.timeout), []);
  function ask(value: string) {
    const message = value.trim().slice(0, 500);
    if (!message || pending.current) return;
    const id = String(performance.now());
    save((h) => [...h, { role: "user", content: message }]);
    suggest(-1);
    think(true);
    pending.current = {
      id,
      timeout: window.setTimeout(
        () => {
          reset();
          online(false);
          save((h) =>
            [
              ...h,
              {
                role: "assistant" as const,
                content: words[lang].offlineHint + " " + words[lang].steps[index][2],
              },
            ].slice(-24)
          );
        },
        origin ? 18000 : 250
      ),
    };
    post({
      type: "ekza:guide",
      id,
      payload: {
        station: ids[index],
        lang,
        message,
        history: history.slice(-4).map((row) => ({ ...row, content: row.content.slice(0, 600) })),
      },
    });
  }
  return { lang, select, history, available, thinking, ask, suggested };
}
