import { useEffect, useState } from "react";
import { tr } from "../../i18n";
import { useEkza } from "../ekza/store";
import { type Course, type Checkpoint, loadLocal } from "../game-portals/learning";
import { lessonRequest } from "../game-portals/lessonRequest";
import { listGames } from "../game-portals/registry";
import { gameFetch } from "../game-portals/source";
import { courses, doorFor } from "./courses";
import { hint } from "./labels";
import { letterSummary } from "./letters";
import { type Activity } from "./session";

type Lesson = Course & { title: string; releaseId: string };
type Profiles = Partial<Record<Activity, Checkpoint>>;

// Each permanent door reads only its reviewed release. Community games can be
// numerous, so use their cache until launch instead of fetching the whole store.
export function useLessonShelf() {
  const account = useEkza().account?.account.id;
  const [extra, setExtra] = useState<Lesson[]>([]);
  const [cloud, setCloud] = useState<{ owner: string; saves: Profiles; failed: boolean }>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setCloud(undefined);
    void listGames(signal, gameFetch)
      .then(async (entries) => {
        if (signal.aborted) return;
        const games = entries.flatMap((e) => (e.app ? [{ ...e, app: e.app }] : []));
        setExtra(games.filter((e) => !doorFor(e.id)));
        if (!account) return;
        const result = { owner: account, saves: {} as Profiles, failed: false };
        await Promise.all(
          games.map(async (entry) => {
            const door = doorFor(entry.id);
            if (!door) return;
            try {
              result.saves[door] = await lessonRequest(entry, account, signal)();
            } catch {
              result.failed = true;
            }
          })
        );
        if (!signal.aborted) setCloud(result);
      })
      .catch(() => {
        if (account && !signal.aborted) setCloud({ owner: account, saves: {}, failed: true });
      });
    return () => controller.abort();
  }, [account]);

  const profile = cloud && cloud.owner === account ? cloud : undefined;
  function summary(id: Activity) {
    const local = loadLocal(courses[id], account);
    const remote = profile?.saves[id];
    const current = remote && !local.pending.length && remote.revision >= local.revision ? remote : local;
    const { value, progress } = current;
    if (id === "letters") {
      const letters = letterSummary(value);
      if (letters)
        return {
          text: letters.resume
            ? tr("Буква {0} · продолжить", letters.resume)
            : progress?.resume || hint.letters,
          score: `А–Я ${letters.ru}/33　·　A–Z ${letters.en}/26`,
          value: letters.ru + letters.en,
          total: 59,
        };
    }
    if (id === "memory" || id === "patterns") {
      const count = progress?.completed ?? (value as { rounds?: number } | null)?.rounds;
      return {
        text: progress?.active ? progress.resume || tr("Продолжить") : hint[id],
        score:
          typeof count === "number" && Number.isSafeInteger(count) && count > 0
            ? tr("Завершено раундов: {0}", count)
            : "",
      };
    }
    if (progress)
      return {
        text: progress.resume || hint[id],
        score: tr("Уроки · {0} из {1}", progress.completed, progress.total),
        value: progress.completed,
        total: progress.total,
      };
    return { text: value ? tr("Продолжить") : hint[id], score: "" };
  }
  const status = !account
    ? tr("Прогресс на этом устройстве")
    : profile?.failed
      ? tr("Нет связи · показан сохранённый прогресс")
      : profile
        ? tr("Занятия в профиле Ekza")
        : tr("Загружаем занятия…");
  return { account, summary, extra, status };
}
