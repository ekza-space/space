// One short, authored conversation per meeting. Only public, stable line keys
// cross the wire. Neither profile text nor private visitor history enters it.
const initial = { trust: 50, tension: 20 };
const topics = ["chart", "light", "guests", "trail", "piano", "forest", "chess"];
const interests = { learn: ["light", "chart"], bond: ["guests", "piano"], lead: ["trail", "chess"] };

// Kepos-style drive scores. Use the other character's response history and
// the occasion to vary the conversation without consuming a model turn.
function decide(profile, self, other, opening, variation) {
  const { drive, curiosity, empathy, resolve } = profile;
  const { trust, tension } = self;
  const motive = (key) => (drive === key ? 35 : 0);
  const scores = {
    ask: curiosity + motive("learn") - tension / 3,
    help: empathy + motive("bond") + (trust - 50) / 2,
    press: resolve + motive("lead") - empathy / 3 - tension / 4,
    resist: resolve / 2 + tension + (50 - trust),
    reconcile: empathy / 2 + tension + other.tension / 2 - 20,
  };
  if (opening === "ask") scores.help += 16;
  if (opening === "press") scores.resist += 20;
  if (opening === "reconcile") scores.reconcile += 48;
  if (Math.max(tension, other.tension) >= 54) scores.reconcile += 80;
  let best = -Infinity;
  let action;
  for (const [key, score] of Object.entries(scores)) {
    const weight = score - (self.action === key ? 55 : 0) + variation();
    if (weight > best) {
      best = weight;
      action = key;
    }
  }
  return action;
}

function receive(profile, self, incoming, first) {
  // Same recipient-sensitive deltas as a Kepos turn. Later passers-by have
  // a smaller effect on an established opinion. Tension eases between visits.
  const [affinity, pressure] = {
    ask: [2 + Math.floor(profile.curiosity / 25), -2],
    help: [9 + Math.floor(profile.empathy / 20), -8],
    press: [-7 - Math.floor(profile.resolve / 20), 19],
    resist: [-5, 11],
    reconcile: [7, -22],
  }[incoming];
  const distance = affinity < 0 ? self.trust : 100 - self.trust;
  const weight = first ? 1 : Math.min(0.5, distance / 90);
  const clamp = (n) => Math.max(0, Math.min(100, n));
  return {
    trust: clamp(self.trust + Math.trunc(affinity * weight)),
    tension: clamp(Math.round(20 + (self.tension - 20) * 0.8) + pressure),
  };
}

export function exchange(a, b, previous) {
  const count = (previous?.count ?? 0) + 1;
  const left = previous?.a ?? initial;
  const right = previous?.b ?? initial;
  // A replay of this pair and meeting number must produce exactly the same
  // result on a fresh process. Vary only the occasion, never use wall time.
  let seed = Math.imul(count, 2654435761) + a.curiosity * 97 + b.resolve * 53 + a.empathy * b.empathy;
  function roll(n) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  }
  const variation = () => (count === 1 ? 0 : roll(43) - 21);
  const opening = decide(a, left, right, undefined, variation);
  const viewB = receive(b, right, opening, count === 1);
  const response = decide(b, { ...viewB, action: right.action }, left, opening, variation);
  const viewA = receive(a, left, response, count === 1);

  const priorTopic = left.line?.split(".")[0];
  const options = [...topics, ...interests[a.drive], ...interests[b.drive]].filter((t) => t !== priorTopic);
  let topic = options[roll(options.length)];
  if (count === 1) topic = "hello";
  else if (priorTopic !== "truce" && (opening === "reconcile" || response === "reconcile")) topic = "truce";
  else if (priorTopic !== "crew" && Math.min(left.trust, right.trust) >= 65 && roll(3) === 0) topic = "crew";

  return {
    count,
    a: { ...viewA, action: opening, line: topic + ".a." + opening },
    b: { ...viewB, action: response, line: topic + ".b." + response },
  };
}
