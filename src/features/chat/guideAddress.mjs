// The same explicit address is required by the chat composer and the guide.
// Never interpret a mention in the middle of a conversation as consent.
const prefix = /^(@(?:kitten|котик|小猫|orbit[ -]kitten)(?=$|[\s,.!?，。！？:：])|(?:котик|kitten|小猫|orbit[ -]kitten)(?=$|[,!?，！？:：]))[\s,，:：]*/iu;

/** @param {string} text */
export const addressedToGuide = (text) => prefix.test(text.trim());

/** @param {string} text */
export const stripAddress = (text) => text.trim().replace(prefix, "").trim();

/**
 * Ignore the translated mention. Latin game names can occur in any language.
 * @param {string} text
 * @param {"ru" | "en" | "zh"} fallback
 */
export function guideLanguage(text, fallback) {
  const question = stripAddress(text);
  const russian = /[а-яё]/iu.test(question);
  const chinese = /\p{Script=Han}/u.test(question);
  if (russian && chinese) return fallback;
  if (russian) return "ru";
  if (chinese) return "zh";
  return /[a-z]{2}/i.test(question) ? "en" : fallback;
}

/** @param {string} text */
export const guideTag = (text) => text.match(prefix)?.[1];
