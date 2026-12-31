import type { Academy } from "../session";
import { Flight } from "./flight";

const flights = new WeakMap<Academy, Flight>();

export function flight(session: Academy) {
  let game = flights.get(session);
  if (!game) {
    let storage: Storage | undefined;
    try {
      storage = window.localStorage;
    } catch {
      /* Optional records. */
    }
    game = new Flight(storage);
    flights.set(session, game);
  }
  return game;
}

export const windows = new WeakMap<Flight, HTMLElement>();
