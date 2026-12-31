type GuideEnvironment = {
  mode: string;
  origin: string;
  socketUrl: string;
  productionSocketUrl: string;
};

export type GuideArchive = {
  turns: { id: number; at: number; question: string; answer: string }[];
  more: boolean;
};

export function createGuideClient(
  { mode, origin, socketUrl, productionSocketUrl }: GuideEnvironment,
  request = fetch
) {
  // A ticket belongs to the guide paired with the current room server.
  // Never send a ticket or the archive cookie to a custom socket host.
  const local = mode === "characters";
  const host = local ? origin : productionSocketUrl;
  if (!local && (mode !== "production" || origin !== "https://space.ekza.io")) return;
  if (socketUrl.replace(/\/$/, "") !== host) return;

  async function post<T>(action: "ticket" | "history" | "forget", body: object): Promise<T> {
    const response = await request(host + "/api/characters/guide/" + action, {
      method: "POST",
      credentials: local ? "same-origin" : "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) throw new Error("Guide unavailable.");
    return response.json();
  }

  return {
    async ticket(visit: string) {
      const { ticket } = await post<{ ticket: string }>("ticket", { visit });
      if (typeof ticket !== "string" || !/^[a-f0-9]{64}$/.test(ticket))
        throw new Error("Invalid guide ticket.");
      return ticket;
    },
    async history(before?: number) {
      const archive = await post<GuideArchive>("history", { before });
      if (
        !Array.isArray(archive.turns) ||
        typeof archive.more !== "boolean" ||
        (archive.more && !archive.turns.length) ||
        archive.turns.some(
          (turn) =>
            !Number.isSafeInteger(turn?.id) ||
            !Number.isSafeInteger(turn.at) ||
            typeof turn.question !== "string" ||
            typeof turn.answer !== "string"
        )
      )
        throw new Error("Invalid guide history.");
      return archive;
    },
    async forget() {
      const result = await post<{ cleared: boolean }>("forget", {});
      if (result.cleared !== true) throw new Error("History was not cleared.");
    },
  };
}

export type GuideClient = NonNullable<ReturnType<typeof createGuideClient>>;
