// The same allowlist is used on the server and for local Kepos scene imports.
// Project only character data. A scene never supplies a model, a script or a destination.
export function line(value, max) {
  const clean = typeof value === "string" ? value.normalize("NFKC").trim() : "";
  if (!clean || Array.from(clean).length > max || /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(clean)) {
    throw Object.assign(new Error("invalid-profile"), { status: 400 });
  }
  return clean;
}

export function profile(data) {
  const { avatar, style, drive, empathy, resolve, curiosity } = data ?? {};
  if (
    !["kitten", "orbit"].includes(avatar) ||
    !["concise", "expressive", "reflective", "storyteller"].includes(style) ||
    !["lead", "learn", "bond"].includes(drive) ||
    ![empathy, resolve, curiosity].every((n) => Number.isInteger(n) && n >= 0 && n <= 100)
  ) {
    throw Object.assign(new Error("invalid-profile"), { status: 400 });
  }
  return {
    avatar,
    name: line(data.name, 24),
    role: line(data.role, 120),
    goal: line(data.goal, 120),
    style,
    drive,
    empathy,
    resolve,
    curiosity,
  };
}

export function readCast(scene, avatar, defaultGoal) {
  const cast = scene?.participants;
  if (!Array.isArray(cast) || cast.length < 2 || cast.length > 4) throw new Error("invalid-cast");
  return cast.map((person) =>
    profile({
      name: person.name,
      role: person.role,
      goal: person.goal ?? defaultGoal,
      style: person.style ?? "concise",
      avatar,
      drive: person.behavior?.drive ?? "learn",
      empathy: person.behavior?.empathy ?? 50,
      resolve: person.behavior?.resolve ?? 50,
      curiosity: person.behavior?.curiosity ?? 50,
    })
  );
}
