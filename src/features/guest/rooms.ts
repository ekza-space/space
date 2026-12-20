/** An explicit guest build must never fall back to the full site on bad input. */
export function guestRooms(config: string): ReadonlyMap<string, number> {
  const rooms = new Map<string, number>();
  for (const item of config.split(",")) {
    const match = /^([1-9]\d{0,6})@(0|[1-9]\d*)$/.exec(item.trim());
    if (!match || rooms.has(match[1]) || !Number.isSafeInteger(Number(match[2]))) return new Map();
    rooms.set(match[1], Number(match[2]));
  }
  // Both native shells use room 1 for Home and cold-start recovery.
  return rooms.has("1") ? rooms : new Map();
}

export function guestDestination(path: string, rooms: ReadonlyMap<string, number>) {
  const id = /^\/(?:space|s)\/([1-9]\d{0,6})$/.exec(path)?.[1];
  return id && rooms.has(id) ? id : "1";
}
