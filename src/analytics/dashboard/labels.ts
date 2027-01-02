import { language, locale } from "../../i18n";

export const t = (ru: string, en: string, zh: string) => (language === "ru" ? ru : language === "zh" ? zh : en);
export const number = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 1 });
export const pct = (n: number, total: number) => (total ? Math.round((100 * n) / total) : 0);
export const date = (ms: number) =>
  new Date(ms).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });
export const time = (ms: number) =>
  new Date(ms).toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  });

export function duration(ms: number) {
  const s = Math.round(ms / 1000);
  const m = Math.floor(s / 60);
  return m >= 60
    ? number(Math.floor(m / 60)) + t(" ч ", "h ", "时") + (m % 60) + t(" мин", "m", "分")
    : (m ? m + t(" мин ", "m ", "分") : "") + (s % 60) + t(" с", "s", "秒");
}

const worlds: Record<string, [string, string, string]> = {
  home: [t("Мой мир", "My Space", "我的空间"), "⌂", "#76e4c2"],
  hall: [t("Зал порталов", "Portal Hall", "传送大厅"), "◎", "#8db8ff"],
  academy: [t("Лекторий", "Lecture hall", "讲堂"), "∫", "#c0a3ff"],
  compute: [t("Серверная","Server room","服务器机房"), "▥", "#ffae58"],
  life: ["Game of Life", "⠗", "#8de9db"],
  garden: [t("Сад мыслей", "Kepos Garden", "思维花园"), "♧", "#bdce86"],
  agora: [t("Агора", "Agora", "哲学广场"), "Ω", "#ffcb81"],
  piano: [t("Рояль", "Grand piano", "三角钢琴"), "♫", "#ffc286"],
  museum: [t("Музей шахмат","Chess museum","国际象棋博物馆"),"♛","#ecbb75"],
  chess: [t("Шахматные задачи", "Chess puzzles", "国际象棋习题"), "♞", "#86dfd1"],
  club: [t("Шахматный клуб", "Chess club", "国际象棋俱乐部"), "♜", "#8fe0af"],
  radar: [t("Перехват", "Intercept", "拦截"), "◈", "#fb9aab"],
  duel: [t("Битва башен", "Tower Duel", "双塔对决"), "♖", "#f5bff6"],
  site: [t("Страницы сайта", "Site pages", "网站页面"), "◇", "#9aa5b7"],
  world: [t("Орбитальные острова", "Orbit Isles", "轨道群岛"), "◍", "#b6c1ff"],
  sandbox: [t("Песочница", "Sandbox", "沙盒"), "✧", "#e5c080"],
  room: [t("Другие комнаты", "Other rooms", "其他房间"), "▤", "#92bdff"],
  planets: [t("Каталог планет", "Planet library", "星球目录"), "◌", "#b9a2ff"],
  planet: [t("Комнаты планет", "Planet rooms", "星球房间"), "◉", "#c7a6fd"],
  forest: [t("Сказочный лес", "Fablewood", "童话森林"), "♧", "#7ce1bd"],
  omoba: [t("OMOBA", "OMOBA", "OMOBA"), "⚔", "#ffcb79"],
  nightshift: [t("Ночная смена", "Nightshift", "夜班"), "☾", "#dca3ff"],
  games: [t("Библиотека игр", "Game library", "游戏库"), "▦", "#fe9aa4"],
  trail: [t("Трассы", "Trail courses", "空中赛道"), "↗", "#8ad2df"],
  build: [t("Редактор трасс", "Trail builder", "赛道编辑器"), "✎", "#8ad2df"],
  computronium: [t("Компьютрониум", "Computronium", "计算晶体"), "✧", "#c39efa"],
  experience: [t("Другие игры", "Other games", "其他游戏"), "✧", "#8ad2df"],
  demo: [t("Демо", "Demo", "演示"), "◫", "#91bbff"],
  cube: [t("Куб", "Cube", "立方体"), "◇", "#91bbff"],
  cosmos: [t("Космос", "Cosmos", "宇宙"), "◇", "#91bbff"],
};

const games: Record<string, string> = {
  circuit: "Light Loop",
  lanterns: "Glow Echo",
  vault: "Sun Vault",
  starfall: "Starfall",
  courier: "Rush Post",
  bloom: "Petal Pop",
  tide: "Tide Hop",
  dash: "Solar Dash",
  frost: "Ice Drift",
};
export function world(id: string): [string, string, string] {
  return worlds[id] ?? [games[id] || id, "✧", "#94b6ff"];
}
