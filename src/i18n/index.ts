import catalog from "./messages.json";

export const languages = { en: "English", zh: "简体中文", ru: "Русский" };
export type Language = keyof typeof languages;
export const preferenceKey = "ekza.language.v1";

export function resolveLanguage(preferred: string | null, device: readonly string[]): Language {
  for (const tag of [preferred, ...device]) {
    const base = tag?.toLowerCase().split(/[-_]/, 1)[0];
    if (base === "en" || base === "zh" || base === "ru") return base;
  }
  return "en";
}

function readLanguage(): Language {
  if (typeof document === "undefined") return "en";
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(preferenceKey);
  } catch {
    // Private browsing can disable storage, including on file URLs.
  }
  const override = new URLSearchParams(location.search).get("lang");
  return resolveLanguage(override ?? saved, navigator.languages?.length ? navigator.languages : [navigator.language]);
}
export const language = readLanguage();
export const locale = {en: "en-US", ru: "ru-RU", zh: "zh-CN"}[language];
if (typeof document !== "undefined") document.documentElement.lang = locale;

// The source is the key. Each entry supplies the other two languages. Keep
// user input, network values, notation and route IDs outside this catalog.
const messages: Record<string, Partial<Record<Language, string>>> = catalog;

export function translate(lang: Language, source: string, ...args: unknown[]) {
  const pattern = messages[source]?.[lang] ?? source;
  return args.length ? pattern.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)])) : pattern;
}
export function tr(source: string, ...args: unknown[]): string {
  // Tools and headless simulation tests use the original source text.
  if (typeof document === "undefined") return source.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)]));
  return translate(language, source, ...args);
}

// Scene labels, canvas textures and course data are created at startup.
// Reopen the current route so every one of them uses the same language.
export function changeLanguage(next: Language) {
  if (next === language) return;
  const url = new URL(location.href);
  try {
    localStorage.setItem(preferenceKey, next);
    url.searchParams.delete("lang");
  } catch {
    url.searchParams.set("lang", next);
  }
  if (url.href === location.href) location.reload();
  else location.replace(url.href);
}
