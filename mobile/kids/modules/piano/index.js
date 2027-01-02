// Portable introductory keyboard practice. No host routing, storage or audio assets.
const copy = {
  ru: {
    tabs: ["Ноты", "Эхо", "Ритм", "Игра"],
    names: ["До", "Ре", "Ми", "Фа", "Соль", "Ля", "Си"],
    sharp: "диез", find: "Найди ноту", hints: ["Слева от пары чёрных", "Между двумя чёрными", "Справа от пары чёрных"],
    listen: "Слушай", echo: "Повтори за мной", repeat: "Ещё раз", start: "Послушать",
    try: "Попробуй ещё", help: "Смотри на подсветку", wait: "Подержи до звезды",
    hold: ["Держи одну долю", "Держи две доли"], any: "Нажми любую клавишу", lift: "Отпусти!",
    free: "Играй как хочешь", freeHint: "Слева звуки ниже, справа выше",
    win: "Звезда твоя!", next: "Дальше", again: "Сначала", home: "К играм",
    mute: "Выключить звук", unmute: "Включить звук", silent: "Смотри на клавиши",
  },
  en: {
    tabs: ["Notes", "Echo", "Beats", "Play"],
    names: ["C", "D", "E", "F", "G", "A", "B"],
    sharp: "sharp", find: "Find the note", hints: ["Left of two black keys", "Between two black keys", "Right of two black keys"],
    listen: "Listen", echo: "Your turn", repeat: "Replay", start: "Listen",
    try: "Try again", help: "Follow the light", wait: "Hold until the star",
    hold: ["Hold for one beat", "Hold for two beats"], any: "Press any key", lift: "Let go!",
    free: "Play your way", freeHint: "Low on the left, high on the right",
    win: "You got a star!", next: "Next", again: "Again", home: "More games",
    mute: "Mute", unmute: "Sound on", silent: "Watch the keys",
  },
  zh: {
    tabs: ["音符", "回声", "节拍", "弹奏"],
    names: ["哆", "来", "咪", "发", "嗦", "拉", "西"],
    sharp: "升", find: "找音符", hints: ["两枚黑键的左边", "两枚黑键的中间", "两枚黑键的右边"],
    listen: "仔细听", echo: "轮到你了", repeat: "再听一次", start: "听一听",
    try: "再试一次", help: "跟着亮光弹奏", wait: "按住直到星星亮起",
    hold: ["按住一拍", "按住两拍"], any: "按下任意琴键", lift: "松手！",
    free: "自由弹奏", freeHint: "左边音低，右边音高",
    win: "得到一颗星！", next: "继续", again: "再来", home: "更多游戏",
    mute: "静音", unmute: "打开声音", silent: "看琴键",
  },
};
const white = [0, 2, 4, 5, 7, 9, 11];
const beat = 720;
const lengths = [1, 2, 1];

export function readProgress(saved) {
  const steps = [0, 1, 2].map((i) => {
    const n = saved?.version === 1 && saved?.steps?.[i];
    return Number.isInteger(n) && n >= 0 && n <= 3 ? n : 0;
  });
  return { version: 1, steps, stars: steps.filter(n => n === 3).length };
}

// Short untimed ear-training drills on the three familiar white keys.
export function makeEcho(round, random = Math.random) {
  const keys = [0, 2, 4];
  const count = round === 0 ? 2 : 3;
  const drill = [];
  while (drill.length < count) {
    const options = keys.filter(note => note !== drill[drill.length - 1]);
    drill.push(options[Math.floor(random() * options.length)]);
  }
  return drill;
}

export function longEnough(round, elapsed) {
  return elapsed >= lengths[round] * beat;
}

function instrument() {
  let audio;
  const voices = new Set();
  function start(note) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    try {
      audio ??= new Context();
      if (audio.state !== "running") audio.resume().catch(() => {});
      const now = audio.currentTime;
      const key = audio.createGain();
      key.connect(audio.destination);
      key.gain.setValueAtTime(0, now);
      key.gain.linearRampToValueAtTime(.14, now + .009);
      key.gain.exponentialRampToValueAtTime(.045, now + .45);
      key.gain.exponentialRampToValueAtTime(.0001, now + 3.2);
      const sources = [1, .32, .11].map((level, i) => {
        const osc = audio.createOscillator();
        const amp = audio.createGain();
        amp.gain.value = level;
        osc.frequency.value = 440 * 2 ** ((note - 9) / 12) * (i + 1);
        osc.connect(amp).connect(key);
        osc.start(now);
        osc.stop(now + 3.3);
        return osc;
      });
      const stop = () => {
        if (!voices.delete(stop)) return;
        // Don't cut a quick tap down to a click.
        const end = Math.max(audio.currentTime, now + .07);
        key.gain.cancelScheduledValues(end);
        key.gain.setTargetAtTime(.0001, end, .035);
        for (const osc of sources) osc.stop(end + .16);
      };
      sources[0].onended = () => { voices.delete(stop); key.disconnect(); };
      voices.add(stop);
      return stop;
    } catch {
      return;
    }
  }
  function unlock() {
    // Some mobile browsers allow a Web Audio resume only on touch release.
    if (audio?.state === "suspended") audio.resume().catch(() => {});
  }
  function quiet() { for (const stop of voices) stop(); }
  return { start, quiet, unlock, close() { quiet(); audio?.close().catch(() => {}); } };
}

// A visual cue for early readers. The face is decorative, the note is
// repeated in the live instruction and on the corresponding white key.
const buddy = `<svg class="piano-buddy" viewBox="0 0 170 100" aria-hidden="true">
  <g fill="#ffc650"><path d="M24 24q1 10 11 11-10 1-11 11-1-10-11-11 10-1 11-11M141 52q3 13 14 15-11 1-14 14-1-13-13-14 12-2 13-15"/></g>
  <circle cx="40" cy="69" r="4" fill="#70d4bf"/><circle cx="128" cy="36" r="4" fill="#ff9d90"/>
  <ellipse cx="80" cy="94" rx="33" ry="4" fill="#ebe4f9"/>
  <path fill="#7960df" d="M93 60V11q0-9 10-5c2 10 24 11 19 29-8-9-13-7-19-9v43z"/>
  <ellipse fill="#7356d7" cx="74" cy="67" rx="30" ry="23" transform="rotate(-12 74 67)"/>
  <ellipse fill="#9277ef" cx="73" cy="63" rx="29" ry="21" transform="rotate(-12 73 63)"/>
  <path d="M53 59q4-8 15-10" fill="none" stroke="#c3b4ff" stroke-width="4" stroke-linecap="round"/>
  <g fill="#ffc2be"><ellipse cx="60" cy="70" rx="5" ry="3"/><ellipse cx="90" cy="66" rx="5" ry="3"/></g>
  <g fill="#21294f"><circle cx="64" cy="64" r="3.5"/><circle cx="85" cy="61" r="3.5"/></g>
  <path d="M71 68q5 7 9-1" fill="none" stroke="#21294f" stroke-width="2.6" stroke-linecap="round"/>
</svg>`;

const notes = '<svg aria-hidden="true" width="1em" height="1em" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4 22 1v15a4.5 3.6 0 1 1-3-3.4V7l-9 2v10a4.5 3.6 0 1 1-3-3.4Z"/></svg>';
const speaker = '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l6-5v16l-6-5H3z" fill="currentColor"/><path class="piano-waves" d="M17 8q3 4 0 8M20 5q5 7 0 14"/><path class="piano-off" d="M17 10l5 5m0-5-5 5"/></svg>';

export function mount(root, { lang = "ru", progress, save, exit }) {
  const t = copy[lang] ?? copy.ru;
  const result = readProgress(progress);
  const audio = instrument();
  const panel = document.createElement("section");
  panel.className = "piano-lesson";
  panel.lang = lang;
  panel.innerHTML = `
    <div class="piano-tools">
      <div class="piano-tabs">${t.tabs.map((name, i) =>
        `<button type="button" class="piano-tab"><span aria-hidden="true">${i < 3 ? "★" : notes}</span>${name}</button>`).join("")}</div>
      <button type="button" class="piano-sound">${speaker}</button>
    </div>
    <div class="piano-stage">
      <div class="piano-progress" aria-hidden="true"><i></i><i></i><i></i></div>
      ${buddy}
      <div class="piano-prompt" role="status" aria-live="polite">
        <strong></strong><span></span>
      </div>
      <div class="piano-demo" aria-hidden="true"></div>
      <div class="piano-track" aria-hidden="true"><i></i><b>★</b></div>
      <div class="piano-actions"><button type="button" class="piano-cta"></button><button type="button" class="piano-again">${t.again}</button></div>
    </div>
    <div class="piano-keys"></div>`;
  root.replaceChildren(panel);
  const $ = sel => panel.querySelector(sel);
  const tabs = [...panel.querySelectorAll(".piano-tab")];
  const pips = [...panel.querySelectorAll(".piano-progress i")];
  const sound = $(".piano-sound");
  const demo = $(".piano-demo");
  const track = $(".piano-track");
  const action = $(".piano-cta");
  const again = $(".piano-again");
  const keys = [];
  const listener = new AbortController();
  const on = (el, type, fn) => el.addEventListener(type, fn, { signal: listener.signal });
  let mode, step, drill, cursor, phase, muted = false;
  let timer, frame, started;
  const held = new Map();

  function message(heading, detail = "") {
    $(".piano-prompt strong").textContent = heading;
    $(".piano-prompt span").textContent = detail;
  }
  function play(note) {
    if (muted) return;
    const stop = audio.start(note);
    if (!stop && phase === "demo") message(t.silent);
    return stop;
  }
  function cancel() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    audio.quiet();
    held.clear();
    keys.forEach(key => key.classList.remove("piano-down", "piano-guide"));
  }
  function draw() {
    tabs.forEach((tab, i) => {
      tab.setAttribute("aria-pressed", String(mode === i));
      tab.classList.toggle("piano-earned", result.steps[i] === 3);
    });
    sound.setAttribute("aria-label", muted ? t.unmute : t.mute);
    sound.setAttribute("aria-pressed", String(muted));
    const win = phase === "win";
    pips.forEach((pip, i) => pip.classList.toggle("piano-filled", step > i));
    $(".piano-progress").hidden = mode === 3 || win;
    demo.hidden = mode !== 1 || win;
    track.hidden = mode !== 2 || win;
    action.hidden = !win && mode !== 1;
    again.hidden = !win;
    $(".piano-actions").hidden = action.hidden;
    action.textContent = win ? (result.stars === 3 ? t.home : t.next) :
      phase === "listen" ? t.start : t.repeat;
    action.disabled = phase === "demo";
    panel.dataset.mode = String(mode);
    panel.dataset.phase = phase;
  }

  function begin(next, current = result.steps[next] ?? 0) {
    cancel();
    mode = next;
    step = current;
    if (step === 3) {
      phase = "win";
      message(t.win);
    } else if (mode === 0) {
      phase = "answer";
      message(t.find + " " + t.names[step], t.hints[step]);
      timer = setTimeout(() => keys[white[step]].classList.add("piano-guide"), 3000);
    } else if (mode === 1) {
      phase = "listen";
      cursor = 0;
      drill = makeEcho(step);
      demo.innerHTML = drill.map(() => "<i>?</i>").join("");
      message(t.listen);
    } else if (mode === 2) {
      phase = "answer";
      track.style.setProperty("--piano-fill", "0%");
      track.classList.toggle("piano-two", lengths[step] === 2);
      message(t.hold[lengths[step] - 1], t.any);
    } else {
      phase = "play";
      message(t.free, t.freeHint);
    }
    draw();
  }

  function advance() {
    clearTimeout(timer);
    phase = "correct";
    keys.forEach(key => key.classList.remove("piano-guide"));
    step++;
    if (result.steps[mode] < step) {
      result.steps[mode] = step;
      result.stars = result.steps.filter(n => n === 3).length;
      save(readProgress(result));
    }
    message("✓ " + (step === 3 ? t.win : t.tabs[mode] + " " + step + "/3"));
    draw();
    timer = setTimeout(() => begin(mode, step), 560);
  }

  function demonstrate() {
    cancel();
    phase = "demo";
    cursor = 0;
    for (const item of demo.children) {
      item.className = "";
      item.textContent = "?";
    }
    draw();
    message(muted ? t.silent : t.listen);
    function show(i) {
      const note = drill[i];
      const key = keys[note];
      key.classList.add("piano-down");
      demo.children[i].textContent = t.names[white.indexOf(note)];
      const stop = play(note);
      timer = setTimeout(() => {
        stop?.();
        key.classList.remove("piano-down");
        if (i + 1 < drill.length) timer = setTimeout(() => show(i + 1), 140);
        else {
          phase = "answer";
          message(t.echo);
          draw();
        }
      }, 520);
    }
    show(0);
  }

  function updateHold() {
    const elapsed = performance.now() - started;
    const done = longEnough(step, elapsed);
    track.style.setProperty("--piano-fill", Math.min(100, 100 * elapsed / (beat * lengths[step])) + "%");
    if (done) message(t.lift);
    else frame = requestAnimationFrame(updateHold);
  }

  function press(key, id, note) {
    if (held.has(id) || phase === "demo") return;
    if (mode !== 3 && held.size) return;
    const stop = play(note);
    held.set(id, { key, stop });
    key.classList.add("piano-down");
    if (phase !== "answer") return;
    if (mode === 2) {
      started = performance.now();
      message(t.hold[lengths[step] - 1], t.wait);
      updateHold();
      return;
    }
    const target = mode === 0 ? white[step] : drill[cursor];
    if (target !== note) {
      keys[target].classList.add("piano-guide");
      message(t.try, t.help);
      return;
    }
    keys[target].classList.remove("piano-guide");
    if (mode === 1) {
      demo.children[cursor++].className = "piano-hit";
      if (cursor < drill.length) {
        message(t.echo);
        return;
      }
    }
    advance();
  }
  function release(id, cancelled = false) {
    const input = held.get(id);
    if (!input) return;
    held.delete(id);
    input.stop?.();
    if (![...held.values()].some(other => other.key === input.key)) input.key.classList.remove("piano-down");
    if (mode === 2 && phase === "answer") {
      cancelAnimationFrame(frame);
      if (!cancelled && longEnough(step, performance.now() - started)) advance();
      else {
        track.style.setProperty("--piano-fill", "0%");
        message(t.hold[lengths[step] - 1], t.wait);
      }
    }
  }

  function makeKey(i, sharp = false) {
    const note = white[i] + Number(sharp);
    const key = document.createElement("button");
    const name = t.names[i];
    key.type = "button";
    key.className = sharp ? "piano-black" : "piano-white";
    key.dataset.note = String(note);
    if (sharp) {
      key.style.left = (i + 1) / 7 * 100 + "%";
      key.setAttribute("aria-label", lang === "zh" ? t.sharp + name : name + " " + t.sharp);
    } else key.innerHTML = `<span>${name}</span>`;
    keys[note] = key;
    $(".piano-keys").append(key);
    on(key, "pointerdown", e => {
      if (e.button !== 0) return;
      key.setPointerCapture(e.pointerId);
      press(key, e.pointerId, note);
    });
    on(key, "pointerup", e => { audio.unlock(); release(e.pointerId); });
    on(key, "pointercancel", e => release(e.pointerId, true));
    on(key, "lostpointercapture", e => release(e.pointerId, true));
    on(key, "keydown", e => {
      if (e.key !== " " && e.key !== "Enter") return;
      e.preventDefault();
      if (!e.repeat) press(key, key, note);
    });
    on(key, "keyup", () => release(key));
    on(key, "blur", () => release(key, true));
    on(key, "click", e => {
      if (e.detail !== 0 || held.has(key)) return;
      press(key, key, note);
      release(key);
    });
  }
  white.forEach((n, i) => {
    makeKey(i);
    if (white[i + 1] === n + 2) makeKey(i, true);
  });
  tabs.forEach((tab, i) => on(tab, "click", () => begin(i)));
  on(again, "click", () => begin(mode, 0));
  on(action, "click", () => {
    if (phase === "win") {
      if (result.stars === 3) exit();
      else begin(result.steps.findIndex(n => n < 3));
    } else if (mode === 1 && phase !== "correct") demonstrate();
  });
  on(sound, "click", () => {
    muted = !muted;
    if (muted) audio.quiet();
    draw();
  });
  function pause() { begin(mode); }
  on(window, "blur", pause);
  on(window, "pagehide", pause);
  on(document, "visibilitychange", () => { if (document.hidden) pause(); });
  const incomplete = result.steps.findIndex(n => n < 3);
  begin(incomplete < 0 ? 3 : incomplete);
  return () => {
    listener.abort();
    cancel();
    audio.close();
    panel.remove();
  };
}
