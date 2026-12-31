// The same explicit address is required by the chat composer and the guide.
// Never interpret a mention in the middle of a conversation as consent.
const prefix = /^(@(?:kitten|котик|小猫|orbit[ -]kitten)(?=$|[\s,.!?，。！？:：])|(?:котик|kitten|小猫|orbit[ -]kitten)(?=$|[,!?，！？:：]))[\s,，:：]*/iu;

/** @param {string} text */
export const addressedToGuide = (text) => prefix.test(text.trim());

/** @param {string} text */
export const stripAddress = (text) => text.trim().replace(prefix, "").trim();

/** @param {string} text */
export const guideTag = (text) => text.match(prefix)?.[1];
