// Do not return any URL component. Links can contain invitations, private
// planet IDs, VRM URLs and binary room data.
const gates: Record<string, string> = {
  "#compute": "compute",
  "#compute-guide":"compute",
  "#garden": "garden",
  "#kepos": "garden",
  "#agora": "agora",
  "#academy": "academy",
  "#piano": "piano",
  "#chess": "chess",
  "#club": "club",
  "#radar": "radar",
  "#duel": "duel",
  "#life": "life",
  "#life-solo": "life",
  "#games": "games",
  "#forest": "forest",
  "#omoba": "omoba",
  "#nightshift": "nightshift",
  "#my-space": "home",
  "#planets": "planets",
  "#world=3": "sandbox",
};
const games = ["circuit", "courier", "dash", "frost", "lanterns", "starfall", "tide"];

export function worldFor(path: string, hash: string): string {
  if (path === "/cosmos") return "cosmos";
  if (path === "/cube") return "cube";
  if (path === "/demo" || path === "/demo2") return "demo";
  if (!/^\/space\/[1-9]\d{0,6}\/?$/.test(path)) return "site";
  const hub = path === "/space/1" || path === "/space/1/";
  if (hub && (hash.startsWith("#home=") || hash.startsWith("#visit="))) return "home";
  if (hub && hash.startsWith("#garden=")) return "garden";
  if (hub && (hash.startsWith("#nightshift=") || hash === "#game/nightshift")) return "nightshift";
  if (hub && hash.startsWith("#game/")) return "experience";
  if (hub && /^#museum(?:=|$)/.test(hash)) return "museum";
  if (hub && Object.prototype.hasOwnProperty.call(gates, hash)) return gates[hash];
  if (hash === "#build" || hash.startsWith("#trail=")) return "build";
  if (/^#world=[123](?:\.|$)/.test(hash)) return "world";
  if (!hub) return "room";
  if (/^#run=(pines|garden)$/.test(hash)) return "trail";
  if (/^#planet=[1-9]\d?$/.test(hash)) return "planet";
  return games.find((id) => hash === "#game=" + id) ?? "hall";
}

export const heartbeat = 20_000;
const idle = 120_000;
const expires = 30 * 60_000;

export type Sample = { id: string; seq: number; elapsed: number; active: boolean; world: string };

export class SessionClock {
  private id = "";
  private seq = 0;
  private since = 0;
  private last = 0;
  private sent = 0;
  private awakeUntil = 0;
  private elapsed = 0;
  private active = false;
  private world = "";

  constructor(
    private random: () => string,
    private emit: (sample: Sample) => void,
  ) {}

  update(now: number, world: string, visible: boolean, action: "tick" | "navigate" | "input" | "resume" | "scene") {
    const changed = world !== this.world;
    if (this.active) {
      this.elapsed += Math.max(0, Math.min(this.awakeUntil, now) - this.last);
    }
    this.last = now;
    if (visible && (changed || action === "input" || action === "resume")) this.awakeUntil = now + idle;
    const active = visible && now < this.awakeUntil;
    if (!active && !this.active) return;
    if (active && (!this.id || now - this.sent >= expires || now - this.since >= 86_400_000)) {
      this.since = now;
      this.id = this.random();
      this.seq = this.elapsed = 0;
    }
    if (action !== "scene" && this.seq && !changed && active === this.active && now - this.sent < heartbeat) return;
    this.sent = now;
    this.world = world;
    this.active = active;
    this.emit({ id: this.id, seq: ++this.seq, elapsed: Math.floor(this.elapsed), active, world });
  }
}
