import { catalog } from "../catalog.mjs";
import { createKit, languages, progressStore, stars } from "../kit.mjs";
import { icon, picture, sky, mascot } from "./art";
import { policy } from "./privacy";
import "./style.css";
import "../world/world.css";
import "../modules/piano/piano.css";

const get = id => document.getElementById(id);
const sheet = get("sheet");
const home = get("home");
const stage = get("stage");
const lesson = get("lesson");
const leave = get("leave");
const notice = get("notice");

let device;
try { device = window.localStorage; } catch { /* Memory-only play */ }
const store = progressStore(device);
const world = get("world");
let worldInstance;
let worldBundle;
const kit = createKit(catalog, store);
let lang = store.read("language");
if (!languages.includes(lang)) lang = "ru";
let lastId = store.read("last");
let noticeTimer;
const pick = (...strings) => strings[languages.indexOf(lang)];
const title = item => pick(...item.name);
const languageTitle = () => pick("Язык", "Language", "语言");
const myStars = () => pick("Мои звёзды", "My stars", "我的星星");
const score = item => stars(store.read(item.id));
const starList = n => Array.from({ length: 3 }, (_, i) =>
  '<span class="' + (i < n ? "won" : "empty") + '">' + icon("star") + '</span>').join("");
const inaccessible = () => {
  notice.textContent = pick("Играем без сохранения на устройстве", "Playing without device saves", "无法保存，仍可继续游戏");
  notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 3300);
};
function showSheet(kind) {
  const language = kind === "language";
  const list = language ? languages.map((code, index) =>
    `<button data-lang="${code}" lang="${code}" aria-pressed="${lang === code}">${["Русский","English","简体中文"][index]} ${lang === code ? icon("check") : ""}</button>`
  ).join("") : catalog.map(course => `<button data-start="${course.id}"><span>${title(course)}</span>
    <span class="earned" aria-label="${score(course)} / 3">${starList(score(course))}</span></button>`).join("");
  sheet.innerHTML = `<div class="sheet-head"><h2 id="sheet-title">${language ? languageTitle() : myStars()}</h2>
      <button id="close" class="round" aria-label="${pick("Закрыть","Close","关闭")}">${icon("exit")}</button></div>
    <div class="choices">${list}</div>
    <p>${language ? pick("В азбуке можно выбрать русский или английский алфавит.", "Choose Russian or English inside Letters.", "在字母游戏中可以选择俄语或英语字母。")
       : pick("Звёзды остаются на этом устройстве.", "Stars stay on this device.", "星星仅保存在本设备上。")}</p>
    <button id="privacy">${policy[lang].title}</button>`;
  get("privacy").onclick = () => {
    get("sheet-title").textContent = policy[lang].title;
    sheet.querySelector(".choices").remove();
    sheet.querySelector("p").remove();
    get("privacy").remove();
    for (const text of [...policy[lang].body, "Ekza · wotorimovako@gmail.com"]) {
      const row = document.createElement("p");
      row.textContent = text;
      sheet.append(row);
    }
    get("close").focus();
    sheet.scrollTop = 0;
  };
  get("close").onclick = () => sheet.close();
  sheet.querySelectorAll("[data-lang]").forEach(button => {
    button.onclick = () => {
      lang = button.dataset.lang;
      sheet.close();
      renderHome();
      if (!store.write("language", lang)) inaccessible();
      get("language").focus({preventScroll:true});
    };
  });
  wireLessons(sheet);
  sheet.showModal();
}
function wireLessons(node) {
  node.querySelectorAll("[data-start]").forEach(button => {
    const item = catalog.find(course => course.id === button.dataset.start);
    button.onclick = () => openLesson(item);
  });
}
function renderHome() {
  document.documentElement.lang = lang;
  const total = catalog.reduce((sum,item) => sum + score(item), 0);
  const recent = catalog.find(item => item.id === lastId);
  const cards = catalog.map(item => `<button class="course ${item.icon}" data-start="${item.id}">
    ${picture(item.icon,lang)}<span class="course-name">${title(item)}</span>
    ${score(item) > 0 ? '<span class="badge">' + icon("star") + score(item) + '</span>' : ""}
  </button>`).join("");
  home.innerHTML = sky() + `<div class="lobby">
    <header class="top">
      <div class="wordmark" aria-label="Ekza Kids">ekza <strong>Kids</strong></div>
      <button class="pill" id="explore" aria-label="${pick("Гулять в 3D", "Explore in 3D", "探索3D世界")}">${icon("cube")} 3D</button>
      <button class="pill" id="progress" aria-label="${myStars()}, ${total}">${icon("star")} ${total}</button>
      <button class="pill" id="language" aria-label="${languageTitle()}">${icon("globe")} ${pick("RU","EN","中文")}</button>
    </header>
    <div class="welcome">
      <div><h1>${pick("Куда полетим?", "Where to?", "去哪里玩？")}</h1>
      ${recent
        ? `<button class="resume" data-start="${recent.id}">${icon("play")}${pick("Продолжить","Continue","继续")} · ${title(recent)}</button>`
        : `<p>${pick("Выбирай игру!", "Pick a game!", "选一个游戏吧！")}</p>`}
      </div>${mascot()}
    </div>
    <div class="shelf">${cards}</div></div>`;
  get("explore").onclick = enterWorld;
  get("progress").onclick = () => showSheet("progress");
  get("language").onclick = () => showSheet("language");
  wireLessons(home);
}
function enterWorld() {
  if (worldInstance || !world.hidden) return;
  home.hidden = true;
  world.hidden = false;
  world.innerHTML = '<button class="pill" id="cancel-world">' + icon("back") + pick("Готовим остров…", "Preparing the island…", "正在准备小岛…") + '</button>';
  get("cancel-world").onclick = back;
  const start = () => {
    if (world.hidden || worldInstance) return;
    try {
      worldInstance = window.ekzaIsland.mountWorld(world, { catalog, title, pick, icon, lang, openLesson, back });
    } catch { failure(); }
  };
  const failure = () => {
    if (world.hidden) return;
    back();
    notice.textContent = pick("3D недоступно. Давай играть здесь!", "3D unavailable. Let’s play here!", "暂时无法打开3D，一起在这里玩吧！");
    notice.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { notice.hidden = true; }, 3300);
  };
  if (window.ekzaIsland) return start();
  if (worldBundle) return;
  // Classic local scripts work on both custom URL schemes and Android WebView.
  worldBundle = document.createElement("script");
  worldBundle.src = "world.js";
  worldBundle.onload = start;
  worldBundle.onerror = () => { worldBundle.remove(); worldBundle = null; failure(); };
  document.head.append(worldBundle);
}
function displayScore(n) {
  get("earned").className = "earned";
  get("earned").setAttribute("aria-label", myStars() + ", " + n);
  get("earned").innerHTML = starList(n);
}
function openLesson(course) {
  if (sheet.open) sheet.close();
  if (!lesson.hidden) return;
  lastId = course.id;
  if (!store.write("last", lastId)) inaccessible();
  home.hidden = true;
  if (worldInstance) {
    worldInstance.pause();
    world.hidden = true;
  }
  lesson.hidden = false;
  leave.innerHTML = icon("back") + '<span>' + pick("Игры","Games","游戏") + '</span>';
  if (worldInstance) leave.innerHTML = icon("back") + "<span>3D</span>";
  leave.setAttribute("aria-label",worldInstance ? pick("На остров", "Back to island", "返回小岛") : pick("К играм", "Back to games", "返回游戏"));
  get("subject").textContent = title(course);
  stage.setAttribute("aria-label", title(course));
  displayScore(score(course));
  leave.focus({preventScroll:true});
  try {
    kit.open(stage, course.id, {
      lang, exit: back,
      update: (n, persisted) => {
        displayScore(n);
        if (!persisted) inaccessible();
      },
    });
  } catch {
    stage.textContent = pick("Игра не открылась. Вернись к другим занятиям.", "This game could not start. Try another one.", "游戏未能打开，请尝试其他游戏。");
  }
}
function back() {
  if (sheet.open) { sheet.close(); return true; }
  if (!world.hidden) {
    worldInstance?.destroy();
    worldInstance = undefined;
    world.replaceChildren();
    world.hidden = true;
    renderHome();
    home.hidden = false;
    get("explore").focus({preventScroll:true});
    return true;
  }
  if (lesson.hidden) return false;
  kit.close();
  lesson.hidden = true;
  if (worldInstance) {
    world.hidden = false;
    worldInstance.resume();
    return true;
  }
  renderHome();
  home.hidden = false;
  home.querySelector(".course[data-start='" + lastId + "']")?.focus({preventScroll:true});
  return true;
}
leave.onclick = back;
// Give a nested activity first refusal. Android Back has no DOM key event.
window.kidsBack = () => {
  if (stage.dataset.forest) {
    const key = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    if (!window.dispatchEvent(key)) return true;
  }
  return back();
};
document.addEventListener("keydown", event => {
  if (event.key !== "Escape" || event.defaultPrevented) return;
  if (stage.dataset.forest) {
    // React's navigation listener on window consumes Escape inside the forest.
    setTimeout(() => { if (!event.defaultPrevented && stage.dataset.forest) back(); }, 0);
  } else if (back()) event.preventDefault();
});
renderHome();
