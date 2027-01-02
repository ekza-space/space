import { useEffect, useRef, useState } from "react";
import { computeRequest } from "../features/ekza/compute";
import { type History, type Ranking, readHistory, readRanking } from "./contributions";
import { issue } from "./ui";

// Read only the open panel. Displayed data never drives a membership change.
// Cancel older reads on navigation and prevent a poll overwriting an opt-out.
export function useContribution(
  accountId: string,
  request: { action: "history"; before?: string } | { action: "ranking" },
  refreshKey: string,
) {
  const { action } = request;
  const before = "before" in request ? request.before : undefined;
  const [history, setHistory] = useState<History>();
  const [ranking, setRanking] = useState<Ranking>();
  const [failure, fail] = useState("");
  const [changeFailed, changeIssue] = useState("");
  const [saving, setSaving] = useState(false);
  const [attempt, retry] = useState(0);
  const reader = useRef<AbortController | undefined>(undefined);
  const writer = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => writer.current?.abort(), []);
  useEffect(() => {
    setHistory(undefined);
    fail("");
  }, [before]);
  useEffect(() => {
    if (saving || writer.current) return;
    let timer: number;
    const load = async () => {
      clearTimeout(timer);
      if (document.hidden || writer.current) return;
      reader.current?.abort();
      const controller = new AbortController();
      reader.current = controller;
      const { signal } = controller;
      try {
        if (action === "history") {
          const data = await computeRequest<History>(accountId, { action, before }, signal);
          if (!signal.aborted) setHistory(readHistory(data, before));
        } else {
          const data = await computeRequest<Ranking>(accountId, { action }, signal);
          if (!signal.aborted) setRanking(readRanking(data));
        }
        if (!signal.aborted) fail("");
      } catch (e) {
        if (!signal.aborted) fail(issue(e));
      } finally {
        if (!signal.aborted && !before) timer = window.setTimeout(load, 60000);
      }
    };
    void load();
    document.addEventListener("visibilitychange", load);
    return () => {
      clearTimeout(timer);
      reader.current?.abort();
      document.removeEventListener("visibilitychange", load);
    };
  }, [accountId, action, before, saving, refreshKey, attempt]);

  async function setListed(listed: boolean) {
    if (action !== "ranking" || !ranking || ranking.listed === listed || writer.current) return;
    reader.current?.abort();
    const controller = new AbortController();
    writer.current = controller;
    changeIssue("");
    setSaving(true);
    fail("");
    try {
      const data = await computeRequest<Ranking>(accountId, { action: "setRanking", listed }, controller.signal);
      if (!controller.signal.aborted) setRanking(readRanking(data));
    } catch (error) {
      if (!controller.signal.aborted) changeIssue(issue(error));
    } finally {
      writer.current = undefined;
      if (!controller.signal.aborted) setSaving(false);
    }
  }
  return {
    history,
    ranking,
    failure: changeFailed || failure,
    refresh: () => {
      changeIssue("");
      retry((n) => n + 1);
    },
    saving,
    setListed,
  };
}
