import { useEffect, useState } from "react";
import { language, tr } from "../../i18n";
import { SandboxGame } from "../../experiences/sandbox";
import { lessonRequest } from "./lessonRequest";
import { awaitingProfile, useEkza } from "../ekza/store";
import {
  courseKey,
  LearningSlot,
  loadLocal,
  reconcile,
  RevisionConflict,
  type Checkpoint,
  type Course,
  type Local,
  type Request,
  type SyncStatus,
} from "./learning";

type Entry = Course & { releaseId: string };
type Props = {
  entry: Entry;
  html: string;
  onExit: () => void;
  onStatus: (phase: "opening" | "ready" | "error") => void;
};

export function LearningGame(props: Props) {
  const account = useEkza().account?.account.id;
  const [asGuest, guestMode] = useState(false);
  if (!asGuest && !account && awaitingProfile()) {
    return (
      <div className="published-status lesson-choice" role="status">
        <strong>{tr("Загружаем занятия…")}</strong>
        <button onClick={props.onExit}>{tr("Назад")}</button>
        <button onClick={() => guestMode(true)}>{tr("Играть как гость")}</button>
      </div>
    );
  }
  const owner = asGuest ? undefined : account;
  return <Lesson key={owner || ""} account={owner} {...props} />;
}

function Lesson({ entry, account, html, onExit, onStatus }: Props & { account?: string }) {
  const [slot, setSlot] = useState<LearningSlot>();
  const [sync, setSync] = useState<SyncStatus>("local");
  const [choice, setChoice] = useState<{ device: Local; cloud: Checkpoint; conflict: boolean }>();
  const [unavailable, setUnavailable] = useState(false);
  const [attempt, retry] = useState(0);
  const key = courseKey(entry, account);
  useEffect(() => {
    let disposed = false;
    const local = loadLocal(entry, account);
    const open = (data: Local, request?: Request) => {
      if (disposed) return;
      const slot = new LearningSlot(entry, key, data, request, setSync);
      setSlot(slot);
      if (request) {
        setSync("synced");
        slot.persist();
        void slot.flush();
      }
    };
    if (!account) open(local);
    else {
      const request = lessonRequest(entry, account);
      void request()
        .then(async (cloud) => {
          if (disposed) return;
          if (local.pending.length) {
            try {
              await reconcile(local, cloud, request);
            } catch (error) {
              if (!(error instanceof RevisionConflict)) throw error;
              if (!disposed) setChoice({ device: local, cloud, conflict: true });
              return;
            }
            open(local, request);
            return;
          }
          const guest = loadLocal(entry);
          if (
            !local.revision &&
            guest.value &&
            (!guest.progress || guest.progress.active || guest.progress.completed)
          ) {
            setChoice({ device: guest, cloud, conflict: false });
            return;
          }
          open({ ...cloud, pending: [] }, request);
        })
        .catch(() => {
          if (disposed) return;
          // An empty, unverified local slot must not turn a transient load error
          // into a first write, bypassing the guest import decision.
          if (!local.value) {
            setUnavailable(true);
            return;
          }
          setSync("offline");
          setSlot(new LearningSlot(entry, key, local, request, setSync));
        });
    }
    return () => {
      disposed = true;
    };
  }, [entry, account, key, attempt]);

  useEffect(() => {
    if (!slot || !account) return;
    const reconnect = () => void slot.flush();
    window.addEventListener("online", reconnect);
    return () => window.removeEventListener("online", reconnect);
  }, [slot, account]);

  function choose(device: boolean) {
    if (!choice || !account) return;
    const { cloud, device: saved } = choice;
    const data: Local = { ...cloud, pending: [] };
    if (device) {
      data.value = saved.value;
      data.progress = saved.progress;
      if (saved.progress)
        data.pending = saved.pending.length
          ? saved.pending
          : [{ value: saved.value, progress: saved.progress }];
    }
    const selected = new LearningSlot(entry, key, data, lessonRequest(entry, account), setSync);
    setChoice(undefined);
    setSlot(selected);
    setSync("synced");
    selected.persist();
    void selected.flush();
  }

  if (unavailable)
    return (
      <div className="published-status lesson-choice" role="dialog" aria-modal="true">
        <strong>{tr("Не удалось загрузить занятия")}</strong>
        <button
          onClick={() => {
            setUnavailable(false);
            retry((n) => n + 1);
          }}
        >
          {tr("Повторить")}
        </button>
        <button
          onClick={() => {
            setUnavailable(false);
            setSlot(new LearningSlot(entry, courseKey(entry), loadLocal(entry), undefined, setSync));
          }}
        >
          {tr("Играть как гость")}
        </button>
        <button onClick={onExit}>{tr("Назад")}</button>
      </div>
    );
  if (choice)
    return (
      <div className="published-status lesson-choice" role="dialog" aria-modal="true">
        <small>EKZA KIDS</small>
        <strong>{choice.conflict ? tr("Где продолжить?") : tr("Перенести занятия в профиль?")}</strong>
        <p>
          {choice.conflict
            ? tr("Прогресс на другом устройстве изменился. Выбери, какую версию оставить.")
            : choice.cloud.revision
              ? tr("В профиле уже есть занятия. Копия с устройства заменит прогресс в профиле.")
              : tr("На устройстве есть занятия гостя. Копируй их только в свой профиль.")}
        </p>
        <button onClick={() => choose(false)}>
          {choice.cloud.revision
            ? tr("Из профиля · {0}", choice.cloud.progress?.completed ?? 0)
            : tr("Начать заново в профиле")}
        </button>
        <button onClick={() => choose(true)}>
          {choice.conflict
            ? tr("С устройства · {0}", choice.device.progress?.completed ?? 0)
            : tr("Скопировать занятия")}
        </button>
        <button onClick={onExit}>{tr("Назад")}</button>
      </div>
    );
  if (!slot)
    return (
      <div className="published-status" role="status">
        {tr("Загружаем занятия…")}
      </div>
    );
  return (
    <>
      <SandboxGame
        html={html}
        saved={slot.data.value}
        save={slot.save}
        onExit={onExit}
        onStatus={onStatus}
        context={{ language }}
      />
      {["offline", "storage", "conflict"].includes(sync) && (
        <button
          className="lesson-sync"
          disabled={sync === "storage"}
          onClick={() => {
            if (sync === "offline" && slot.data.pending.length) void slot.flush();
            else {
              setSlot(undefined);
              retry((n) => n + 1);
            }
          }}
        >
          {sync === "conflict"
            ? tr("Есть другая версия · выбрать")
            : sync === "storage"
              ? tr("Не хватает места для сохранения")
              : tr("Без связи · повторить")}
        </button>
      )}
    </>
  );
}
