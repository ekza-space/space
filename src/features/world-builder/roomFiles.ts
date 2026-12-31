import { tr } from "../../i18n";
import type { RealtimeSocket } from "../../realtime/protocol";

// References are local to the open panel, never serialized into the shared room.
const files = new Map<string, File>();
export const roomFile = (ref: string) => files.get(ref);
export function stageFile(file: File) {
  const ref = "preview:" + crypto.randomUUID();
  files.set(ref, file);
  return { ref, release: () => files.delete(ref) };
}

const chunkSize = 120 * 1024;
export async function publishModel(
  file: File,
  socket: RealtimeSocket,
  roomId: string,
  signal: AbortSignal,
  progress: (percent: number) => void,
) {
  const id = socket.id;
  for (let offset = 0; offset < file.size; offset += chunkSize) {
    const bytes = new Uint8Array(await file.slice(offset, offset + chunkSize).arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    signal.throwIfAborted();
    if (!socket.connected || socket.id !== id) break;
    const result = await socket.timeout(15000).emitWithAck("room asset", {
      roomId,
      offset,
      total: file.size,
      data: btoa(binary),
    });
    if (result.error === "quota")
      throw new Error(tr("Хранилище комнаты заполнено. Добавьте модель по ссылке."));
    if (!result.ok) break;
    const sent = offset + bytes.length;
    progress(Math.round((sent * 100) / file.size));
    if (sent === file.size && result.hash && /^[a-f0-9]{64}$/.test(result.hash)) {
      return "ekza:asset:" + result.hash;
    }
  }
  throw new Error(tr("Не удалось загрузить модель. Проверьте подключение и права редактора."));
}
