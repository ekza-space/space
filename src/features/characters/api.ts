export type Designer = {
  id: string;
  ownerId: string;
  author: string;
  name: string;
  personality: string;
  avatar: "kitten" | "orbit";
  style: "jazz" | "garden" | "lounge";
  preferredNodeId: string | null;
  sponsoredByMe: boolean;
  canUseSponsor: boolean;
};

export type Receipt = {
  id: string;
  characterId: string;
  characterName: string;
  playerId: string;
  player: string;
  payerId: string;
  payer: string;
  authorId: string;
  author: string;
  nodeId: string;
  nodeName: string;
  model: string;
  createdAt: number;
  status: "pending" | "failed" | "ready" | "saved" | "declined";
  inputTokens: number | null;
  outputTokens: number | null;
  gpuCredits: number;
  authorCredits: number;
  say?: string;
  props?: string[];
};

export type Snapshot = {
  me: {
    id: string;
    name: string;
    balance: number;
    earnedGpu: number;
    reserved: number;
    earnedAuthor: number;
  };
  characters: Designer[];
  nodes: { id: string; name: string; model: string; busy: boolean; earned: number }[];
  history: Receipt[];
  rooms: Receipt[];
  roomsEnabled: boolean;
  paired: boolean;
};

export async function post<T>(path: string, data = {}): Promise<T> {
  const res = await fetch("/api/characters/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    credentials: "same-origin",
    redirect: "error",
    signal: AbortSignal.timeout(["ask", "resident/talk", "resident/preview"].includes(path) ? 65_000 : 9_000),
  });
  const reply = await res.json();
  if (!res.ok) throw new Error(reply.error ?? "Studio unavailable.");
  return reply;
}
