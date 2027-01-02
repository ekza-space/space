import { getSocketUrl } from "../../config/appConfig";
import { ArenaSession, PendingSeats } from "./arena";

const pending = new PendingSeats();

export function prepareNightshift(name: string, signal: AbortSignal): Promise<string> {
  return pending.prepare(new ArenaSession(getSocketUrl()), name, signal);
}

export function discardNightshift(invite: string) {
  pending.take(invite)?.close();
}

export function enterNightshift(invite?: string) {
  return (invite && pending.take(invite)) || new ArenaSession(getSocketUrl());
}
