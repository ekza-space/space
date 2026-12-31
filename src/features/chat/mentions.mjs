import { addressedToGuide, guideTag, stripAddress } from "./guideAddress.mjs";

// A display name can contain spaces or look like a reserved Guide command.
// Only the explicit kitten target should send a player question to the model.
export function playerTag(name) {
  const clean = name.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, "").trim();
  if (!clean) return "";
  const escaped = clean.replace(/[«»]/gu, '"');
  return addressedToGuide("@" + clean) || /[,@«»]/u.test(clean) ? "@«" + escaped + "»" : "@" + clean;
}

const playerPrefix = /^(@(?:«[^»]+»|[^,\n]{1,80})),(?=\s|$)\s*/u;

export function addressedDraft(input, tag, query = "") {
  const text = input.trimStart();
  const body =
    query && text === query
      ? ""
      : addressedToGuide(text)
        ? stripAddress(text)
        : text.replace(playerPrefix, "");
  const draft = tag + ", " + body;
  return draft.length > 200 ? null : draft;
}

export function splitMention(text) {
  const tag = guideTag(text);
  if (tag?.startsWith("@")) return { tag, body: stripAddress(text) };
  const player = text.match(playerPrefix);
  if (player) return { tag: player[1], body: text.slice(player[0].length) };
  const simple = text.match(/^(@[^\s,，:：]+)[\s,，:：]+/u);
  return simple && { tag: simple[1], body: text.slice(simple[0].length) };
}

export function hasPublicMessage(input) {
  const text = input.trim();
  if (addressedToGuide(text)) return !!stripAddress(text);
  return !!text && text !== "@" && !!text.replace(playerPrefix, "");
}
