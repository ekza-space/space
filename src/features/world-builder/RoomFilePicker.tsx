import { useLayoutEffect, useRef, useState } from "react";
import { tr } from "../../i18n";
import type { RealtimeSocket } from "../../realtime/protocol";
import { publishModel, stageFile } from "./roomFiles";
import { loadRoomModel } from "./roomModel";
import { MODEL_LIMITS } from "./roomModelPool";

export default function RoomFilePicker({
  socket,
  roomId,
  publish,
  add,
}: {
  socket?: RealtimeSocket | null;
  roomId?: string;
  publish: boolean;
  add: (reference: string, name: string) => void;
}) {
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const scope = useRef<AbortController | null>(null);
  const releases = useRef(new Set<() => void>());
  useLayoutEffect(() => {
    const controller = new AbortController();
    scope.current = controller;
    const local = releases.current;
    return () => {
      controller.abort();
      local.forEach((release) => release());
      local.clear();
    };
  }, [roomId, publish]);

  async function pick(file: File) {
    setError("");
    if (!/\.glb$/i.test(file.name) || file.size < 28 || file.size > MODEL_LIMITS.download) {
      setError(tr("Выберите GLB со встроенными текстурами до 16 МиБ."));
      return;
    }
    const signal = scope.current!.signal;
    const staged = stageFile(file);
    setProgress(0);
    let checked = false;
    try {
      // Check the decoded geometry, draw and texture budgets before sending bytes.
      const source = await loadRoomModel(staged.ref, signal);
      source.dispose();
      signal.throwIfAborted();
      checked = true;
      if (publish) {
        if (!socket || !roomId) throw new Error(tr("Connecting…"));
        const ref = await publishModel(file, socket, roomId, signal, setProgress);
        signal.throwIfAborted();
        add(ref, file.name);
      } else {
        add(staged.ref, file.name);
        releases.current.add(staged.release);
      }
    } catch (e) {
      if (!signal.aborted)
        setError(
          checked && e instanceof Error
            ? e.message
            : tr("Не удалось открыть GLB. Проверьте текстуры и размер модели."),
        );
    } finally {
      if (!releases.current.has(staged.release)) staged.release();
      if (!signal.aborted) setProgress(undefined);
    }
  }

  return (
    <section className="space-y-2">
      <input
        type="file"
        id="room-model-file"
        ref={input}
        hidden
        accept=".glb,model/gltf-binary"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void pick(file);
        }}
      />
      <button
        type="button"
        disabled={progress !== undefined}
        onClick={() => input.current?.click()}
        className="flex min-h-[46px] w-full items-center justify-between rounded-lg bg-[#dfebd7] px-4 text-sm font-semibold text-[#17261e] hover:bg-white disabled:opacity-70"
      >
        {progress !== undefined
          ? progress + " %"
          : publish
            ? tr("Загрузить и разместить")
            : tr("Примерить свою модель")}
        <span className="text-xs font-normal tracking-widest">GLB ＋</span>
      </button>
      <p className="text-xs leading-5 text-white/70">
        {publish
          ? tr(
              "До 16 МиБ на файл, 64 МиБ на комнату. Файл останется доступен по ссылке даже после удаления объекта.",
            )
          : tr("До 16 МиБ. Файл останется на устройстве. После закрытия примерки изменения исчезнут.")}
      </p>
      {error && (
        <p role="alert" className="text-xs text-red-200">
          {error}
        </p>
      )}
    </section>
  );
}
