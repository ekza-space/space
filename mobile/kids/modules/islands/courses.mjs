// The native app installs a fixed set of courses. A new catalog entry must
// never silently acquire permission to run on a child's device.
export const courses = new Map([
  ["letter-isles", { repo: "letter-isles", units: 59 }],
  ["counting-islands", { repo: "counting-islands", units: 12 }],
  ["memory-islands", { repo: "logic-islands", units: 999 }],
  ["pattern-islands", { repo: "logic-islands", units: 999 }],
  ["moon-mail", { repo: "moon-mail", units: 12 }],
]);

const maxBytes = 65_536;
export function checkpoint(id, value, progress) {
  const course = courses.get(id);
  if (!course || progress?.total !== course.units ||
      !Number.isInteger(progress.completed) || progress.completed < 0 ||
      progress.completed > course.units) throw new Error("Invalid course progress");

  const payload = JSON.stringify(value);
  if (!payload || payload.length > maxBytes || new TextEncoder().encode(payload).length > maxBytes)
    throw new Error("Invalid course save");

  // Stars reward the first three completed units. No per-attempt history,
  // practice identifiers or names pass out of the frame.
  const completed = progress.completed;
  return { id, schema: 1, stars: Math.min(3, completed), completed, value: JSON.parse(payload) };
}

export function resume(id, progress) {
  if (progress?.id !== id || progress.schema !== 1) return null;
  try {
    return checkpoint(id, progress.value, {
      completed: progress.completed, total: courses.get(id).units,
    }).value;
  } catch {
    return null;
  }
}
