// Rules advance on accepted commands. Camera movement and animation never advance a turn.
const CORE = [0, 0, 0];
const BRIDGE = [0, 3, 0];
const COOLANT = [0, -2, 2];
const LIMIT = 12;
const key = point => point.join(",");
const add = (a, b) => a.map((value, index) => value + b[index]);
const DIRECTIONS = [[1,0,0], [-1,0,0], [0,1,0], [0,-1,0], [0,0,1], [0,0,-1]];
const branches = [
  [[0,0,0], [-1,0,0], [-2,0,0], [-2,1,0], [-2,2,0], [-2,3,0], [-1,3,0]],
  [[1,0,0], [2,0,0], [2,1,0], [2,2,0], [2,3,0], [1,3,0]],
  [[0,0,1], [0,0,2], [0,-1,2]],
  [[-2,1,-1], [-2,1,-2], [-2,2,-2], [2,1,-1]]
];
const cellAt = (state, position) => state.cells.find(c => key(c.pos) === key(position));
const makeCell = (pos, heat = 2) => ({pos, heat});
const titles = {think:"Думать", cool:"Остыть", grow:"Расти"};

export function initialState() {
  return {
    cells: branches.flat().map(pos => makeCell(pos, key(pos) === key(CORE) ? 5 : 2)),
    turn: 0, thoughts: 0, phase: "learn", history: [], memory: [], third: null,
    tips: {bloom:[2,1,-1], vein:[0,-1,2]}, route: [], coldAge: 0, beat: 0,
    trialThoughts: 0, last: null, note:"Запиши два действия. Затем замкни верхнее кольцо."
  };
}

// The actual connected path, used by both memory and the traveling pulse.
function distances(cells, start) {
  const occupied = new Set(cells.map(c => key(c.pos)));
  const previous = new Map([[key(start), null]]);
  const distance = new Map([[key(start), 0]]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i];
    for (const delta of DIRECTIONS) {
      const next = add(current, delta);
      const id = key(next);
      if (occupied.has(id) && !previous.has(id)) {
        previous.set(id, current);
        distance.set(id, distance.get(key(current)) + 1);
        queue.push(next);
      }
    }
  }
  return {previous, distance};
}
function ringRoute(cells, bridge) {
  const neighbors = DIRECTIONS.map(d => add(bridge, d))
    .filter(p => cells.some(c => key(c.pos) === key(p)));
  if (neighbors.length !== 2) return [];
  const [start, end] = neighbors;
  const {previous} = distances(cells, start);
  if (!previous.has(key(end))) return [];
  const route = [];
  for (let p = end; p; p = previous.get(key(p))) route.push(p);
  return [bridge, ...route.reverse()];
}
function nextTip(state, target) {
  if (target === "bridge") return BRIDGE;
  const tip = state.tips[target];
  if (!tip) return null;
  const next = add(tip, target === "vein" ? [0,-1,0] : [0,0,-1]);
  if (next[1] < -2 || next[2] < -3 || cellAt(state, next)) return null;
  return next;
}
export function growthChoices(state) {
  return [
    {id:"bridge", pos:BRIDGE, name:"Замкнуть кольцо", enabled:state.history.length === 2 && !state.route.length},
    {id:"vein", pos:nextTip(state,"vein"), name:"К холодной жиле", enabled:true},
    {id:"bloom", pos:nextTip(state,"bloom"), name:"Удлинить ветвь", enabled:true}
  ].filter(choice => choice.pos && !cellAt(state, choice.pos));
}
export function heatOf(state) {
  return Math.max(...state.cells.map(c => c.heat));
}

function execute(state, command) {
  const next = {...state, turn:state.turn+1, last:command, cells:state.cells.map(c => ({...c}))};
  const core = cellAt(next, CORE);
  if (command.op === "grow") {
    const position = nextTip(state, command.target);
    if (position && !cellAt(state, position)) {
      next.cells.push(makeCell(position, 1));
      core.heat++;
      if (command.target !== "bridge") next.tips = {...state.tips, [command.target]:position};
      next.note = command.target === "vein" ? "Холод пошёл по ветви к ядру." : "Ветвь выросла на одну клетку.";
    } else next.note = "Ветвь достигла края пластины.";
  } else if (command.op === "think") {
    const gain = Math.max(1, Math.floor(next.cells.filter(c => key(c.pos) !== key(COOLANT)).length / 5));
    next.thoughts += gain;
    for (const c of next.cells) c.heat += key(c.pos) === key(CORE) ? 3 : 2;
    next.note = "Импульс прошёл по кристаллу.";
  } else {
    for (const c of next.cells) c.heat = Math.max(0, c.heat - 3);
    next.note = "Грани остывают.";
  }
  if (cellAt(next, COOLANT)) {
    next.coldAge = state.coldAge+1;
    const {distance} = distances(next.cells, COOLANT);
    for (const c of next.cells) {
      if (distance.get(key(c.pos)) < next.coldAge) c.heat = Math.max(0,c.heat-1);
    }
  }
  if (heatOf(next) >= LIMIT) {
    next.phase = "lost";
    next.note = "Ядро перегрелось. Измени один ход и посмотри, выживет ли оно.";
  }
  return next;
}

export function step(state, action) {
  if (!action || typeof action !== "object") return state;
  const auto = action.op === "tick";
  if (action.op === "release") {
    if (state.phase !== "ready") return state;
    return {...state, phase:"auto", beat:0, trialThoughts:state.thoughts, note:"Три круга без вмешательства."};
  }
  if (auto && state.phase !== "rehearse" && state.phase !== "auto") return state;
  if (!auto && state.phase !== "learn" && state.phase !== "intervene") return state;
  const sequence = state.phase === "auto" ? [...state.memory, state.third] : state.memory;
  const command = auto ? sequence[state.beat % sequence.length] : action;
  if (!Object.hasOwn(titles,command?.op)) return state;
  if (!auto && command.op === "grow" && !growthChoices(state).some(c => c.id === command.target && c.enabled)) return state;
  const next = execute(state, command);
  if (next.phase === "lost") return next;
  if (auto) {
    next.beat++;
    if (state.phase === "rehearse" && next.beat === 2) {
      next.phase = "intervene";
      next.note = "Теперь твой ход. Он станет третьей командой.";
    } else if (next.beat === 9) {
      next.phase = next.thoughts-next.trialThoughts >= 6 ? "won" : "quiet";
      next.note = next.phase === "won" ? "Три круга. Твой ритм живёт сам." : "Кристалл выжил, но породил слишком мало мыслей.";
    }
    return next;
  }
  if (state.phase === "intervene") {
    next.third = command; next.phase = "ready";
    next.note = "Привычка готова. Отпусти кристалл на три круга.";
  } else if (command.op === "grow" && command.target === "bridge") {
    next.route = ringRoute(state.cells, BRIDGE);
    next.memory = [...state.history]; next.phase = "rehearse"; next.beat = 0;
    next.note = "Кольцо замкнулось. Смотри, что он повторит.";
  } else {
    next.history = [...state.history, command].slice(-2);
    next.note = next.history.length === 2
      ? "Пара записана. Замкни кольцо или сначала дотянись до холода."
      : "Первая команда записана. Выбери ещё одну.";
  }
  return next;
}

export function createSession({saved, save} = {}) {
  let state = initialState(), log = [], rewindIndex = null, timer, paused = false;
  const listeners = new Set();
  function apply(action) {
    const next = step(state, action);
    if (next === state) return false;
    if (action.op !== "tick" && action.op !== "release") rewindIndex = log.length;
    state = next;
    log.push(action);
    return true;
  }
  function replay(actions) {
    state = initialState(); log = []; rewindIndex = null;
    for (const action of actions) if (!apply(action)) return false;
    return true;
  }
  if (saved?.version === 1 && Array.isArray(saved.actions) && saved.actions.length <= 512) {
    try { if (!replay(saved.actions)) replay([]); } catch { replay([]); }
  }
  function schedule() {
    clearTimeout(timer);
    if (!paused && (state.phase === "rehearse" || state.phase === "auto")) {
      timer = setTimeout(() => act({op:"tick"}), 1050);
    }
  }
  function notify() {
    try { save?.({version:1, actions:[...log]}); } catch { /* Storage may be unavailable. */ }
    listeners.forEach(fn => fn()); schedule();
  }
  function act(action) {
    if (apply(action)) notify();
  }
  schedule();
  return {
    getSnapshot:() => state, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    act, canRewind:() => rewindIndex !== null,
    rewind() { if (rewindIndex !== null) { replay(log.slice(0,rewindIndex)); notify(); } },
    reset() { replay([]); notify(); },
    pause(value = true) { paused = value; schedule(); },
    dispose() { paused = true; clearTimeout(timer); listeners.clear(); }
  };
}
