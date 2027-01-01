import { requestLesson } from "../ekza/store";
import { readActivity, RevisionConflict, type Course, type Request } from "./learning";

type Entry = Course & { releaseId: string };

export function lessonRequest(entry: Entry, accountId: string, parent?: AbortSignal): Request {
  return async (write) => {
    const controller = new AbortController();
    const close = () => controller.abort();
    parent?.throwIfAborted();
    parent?.addEventListener("abort", close, { once: true });
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
      const result = await requestLesson(
        accountId,
        {
          appId: entry.id,
          releaseId: entry.releaseId,
          action: write ? "save" : "load",
          ...write,
        },
        controller.signal
      );
      if (result.status === 409) throw new RevisionConflict();
      if (!result.ok) throw new Error("Cannot sync this lesson");
      const data = await result.json();
      if (data.revision === 0 && data.value === null && !write)
        return { revision: 0, value: null, progress: null };
      if (
        !Number.isSafeInteger(data.revision) ||
        data.revision < 1 ||
        !data.value ||
        typeof data.value !== "object"
      )
        throw new Error("Invalid checkpoint");
      return { revision: data.revision, value: data.value, progress: readActivity(entry.app, data).progress };
    } finally {
      parent?.removeEventListener("abort", close);
      clearTimeout(timeout);
    }
  };
}
