import { tr, language } from "../../../i18n";
import { pieces, type Practice, type Piece } from "./practice";
export const groups = {
  all: tr("Все"),
  here: tr("В Ekza"),
  school: tr("Пьесы"),
  bach: tr("Бах"),
  scales: tr("Гаммы"),
  technique: tr("Техника"),
};
export type Group = keyof typeof groups;
export type Item = {
  id: string;
  composer: string;
  collection?: string;
  code?: string;
  titles: string[];
  group: "school" | "bach" | "technique" | "scales" | "vibe";
  free: boolean;
};
type Catalog = { sha: string; items: Item[] };
type Scores = { sha: string; lessons: Record<string, Omit<Piece, "title" | "url" | "credit">> };
declare const __VIBE_OFFLINE__: { catalog: Catalog; practice: Scores };
const offline = typeof __VIBE_OFFLINE__ === "undefined" ? null : __VIBE_OFFLINE__;
export const name = (item: Item) => item.titles[{ ru: 0, en: 1, zh: 2 }[language]];
export const clean = (s: string) =>
  s
    .toLowerCase()
    .replace(/ё/g, "е")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9а-я\u4e00-\u9fff]/g, "");
const aliases: Record<string, string> = {
  bach: "бах 巴赫",
  chopin: "шопен 肖邦",
  beethoven: "бетховен 贝多芬",
  moonlight: "лунная соната 月光",
  mozart: "моцарт 莫扎特",
  debussy: "дебюсси 德彪西",
  hanon: "ганон 哈农",
  czerny: "черни 车尔尼",
  tchaikovsky: "чайковский 柴可夫斯基",
  schumann: "шуман 舒曼",
  grieg: "григ 格里格",
  schubert: "шуберт 舒伯特",
  liszt: "лист 李斯特",
  invention: "инвенция 创意曲",
};
export const localItems: Item[] = pieces.map((piece, i) => ({
  id: "bach-invention-" + String(i + 1).padStart(2, "0"),
  composer: "J.S. Bach",
  code: "BWV " + piece.bwv,
  titles: Array(3).fill(tr("Инвенция № {0}", i + 1)),
  group: "bach",
  free: true,
}));
export const searchKey = (it: Item) => {
  const text = [it.id, it.composer, it.collection, it.code, ...it.titles].join(" ");
  return clean(
    text +
      " " +
      Object.keys(aliases)
        .filter((key) => text.toLowerCase().includes(key))
        .map((key) => aliases[key])
        .join(" "),
  );
};
let catalog: Catalog | undefined = offline?.catalog;
let practice: Scores | undefined = offline?.practice;
async function request<T>(file: string): Promise<T> {
  const response = await fetch("/vibe/v1/" + file + ".json", { credentials: "omit" });
  if (!response.ok) throw Error(file);
  return response.json();
}

export function cachedItems() {
  return catalog?.items;
}
export async function library() {
  if (!catalog) {
    const data = await request<Catalog>("catalog");
    if (!Array.isArray(data.items)) throw Error();
    catalog = data;
  }
  return catalog.items;
}
export function lookup(id: string): Piece | number | undefined {
  const i = localItems.findIndex((b) => b.id === id);
  if (i >= 0) return i;
  const item = catalog?.items.find((i) => i.id === id);
  const data = practice?.lessons[id];
  if (!item || item.group === "vibe" || practice?.sha !== catalog?.sha || !data?.rows?.length) return;
  return { ...data, id, group: item.group, title: name(item), url: "", credit: "Vibe Piano" };
}
export async function loadScore(id: string) {
  const cached = lookup(id);
  if (cached !== undefined) return cached;
  const entry = (await library()).find((i) => i.id === id);
  if (!entry || entry.group === "vibe") throw Error("Unavailable");
  practice ??= await request<Scores>("practice");
  const piece = lookup(id);
  if (piece === undefined) {
    practice = undefined;
    throw Error("Missing practice score");
  }
  return piece;
}
export function practiceLink(p: Practice) {
  const { hand, loop, tempo, piece } = p.snapshot();
  const url = new URL("/space/1", location.origin);
  url.searchParams.set("piece", p.piece.id ?? localItems[piece].id);
  url.searchParams.set("loopHands", hand);
  if (loop) url.searchParams.set("loopBars", loop.start + 1 + "-" + (loop.end + 1));
  else url.searchParams.set("bar", String(p.bar + 1));
  url.searchParams.set("tempo", String(tempo));
  url.hash = "piano";
  return url.href;
}
export function applyLink(p: Practice, piece: Piece | number, params: URLSearchParams) {
  const hand = params.get("loopHands");
  p.choose(piece, hand === "left" || hand === "right" ? hand : "both");
  const tempo = Number(params.get("tempo"));
  if ([1, 0.8, 0.6, 0.4].includes(tempo)) p.tempo(tempo);
  const range = params.get("loopBars")?.match(/^(\d+)-(\d+)$/);
  if (range) p.repeat(Number(range[1]) - 1, Number(range[2]) - 1);
  else if (params.has("bar")) p.jump(Number(params.get("bar")) - 1);
  p.ribbon(true);
}
