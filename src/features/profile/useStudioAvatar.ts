import { tr } from "../../i18n";
import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { loadStudioAvatar, parseStudioLaunch, type PublishedStudioAvatar } from "./studioAvatar";
import { applyStudioRenderEvent, type StudioRenderState } from "./studioAvatarPresentation";

type StudioState = StudioRenderState & {
  requestKey: string;
  manifest: PublishedStudioAvatar | null;
  loading: boolean;
};
const EMPTY: StudioState = { requestKey: "", manifest: null, objectUrl: "", loading: false, error: null, renderStatus: "idle" };

export function useStudioAvatar() {
  const { search } = useLocation();
  const [state, setState] = useState<StudioState>(EMPTY);
  const [attempt, setAttempt] = useState(0);
  const params = new URLSearchParams(search);
  const active = params.has("studioAvatar") || params.has("studioApi");
  const requestKey = `${search}\n${attempt}`;
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const onRenderReady = useCallback((objectUrl: string) => {
    setState((previous) => previous.requestKey === requestKey
      ? applyStudioRenderEvent(previous, { objectUrl, status: "ready" }) : previous);
  }, [requestKey]);
  const onRenderError = useCallback((objectUrl: string) => {
    setState((previous) => previous.requestKey === requestKey
      ? applyStudioRenderEvent(previous, { objectUrl, status: "error" }) : previous);
  }, [requestKey]);

  useEffect(() => {
    if (!active) { setState(EMPTY); return; }
    const controller = new AbortController();
    let objectUrl = "";
    let timedOut = false;
    let disposed = false;
    const timer = window.setTimeout(() => { timedOut = true; controller.abort(); }, 60_000);
    setState({ ...EMPTY, requestKey, loading: true });
    void (async () => {
      try {
        const launch = parseStudioLaunch(search);
        if (!launch) return;
        const result = await loadStudioAvatar(launch, controller.signal);
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(result.blob);
        setState({ requestKey, manifest: result.manifest, objectUrl, loading: false, error: null, renderStatus: "rendering" });
      } catch (error) {
        if (disposed || (controller.signal.aborted && !timedOut)) return;
        setState({ ...EMPTY, requestKey, error: timedOut ? tr("The model download timed out. Please retry.") :
          error instanceof Error ? error.message : tr("The avatar could not be loaded. Please retry.") });
      } finally { window.clearTimeout(timer); }
    })();
    return () => {
      disposed = true;
      controller.abort();
      window.clearTimeout(timer);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [active, search, requestKey]);

  // Do not display a previous avatar during the render before the new effect starts.
  const current = state.requestKey === requestKey ? state : { ...EMPTY, loading: active };
  return { ...current, active, retry, onRenderReady, onRenderError };
}
