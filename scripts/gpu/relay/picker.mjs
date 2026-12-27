import { account, session } from "./browser.mjs";
const panel = document.querySelector("#devices");
const status = document.querySelector("#status");
const login = "https://www.ekza.io/login?app=kepos";
let busy = false;
function button(label, description, action, disabled = false) {
  const btn = document.createElement("button");
  const strong = document.createElement("strong");
  const span = document.createElement("span");
  strong.textContent = label;
  span.textContent = description;
  btn.disabled = disabled;
  btn.append(strong, span);
  btn.onclick = action;
  panel.append(btn);
}
async function choose(device) {
  if (busy) return;
  busy = true;
  status.textContent = "Подключение к компьютеру…";
  try {
    window.ekzaKepos = await session(device, () => location.reload());
    const request = await window.ekzaKepos.request("/catalog", {}, AbortSignal.timeout(15000));
    if (!request.ok || !(await request.json()).models.length) throw Error();
    document.querySelector("#picker").remove();
    document.getElementById("root").hidden = false;
    await import(document.documentElement.dataset.entry);
  } catch {
    if (window.ekzaKepos) return window.ekzaKepos.leave();
    busy = false;
    status.textContent = "Компьютер недоступен. Проверьте подключение и повторите.";
  }
}
async function load() {
  if (busy) return;
  busy = true;
  panel.replaceChildren();
  try {
    const { username, devices } = await account("devices");
    document.querySelector("#identity").textContent = "@" + username;
    status.textContent = devices.length
      ? "Выберите свой компьютер"
      : "К этому аккаунту пока не подключён компьютер.";
    for (const device of devices)
      button(
        device.label,
        (device.online ? "В сети" : "Не в сети") + "  ·  " + device.model,
        () => choose(device),
        !device.online,
      );
    if (!devices.length)
      button("Как подключить GPU", "Серверная Ekza Space", () =>
        location.assign("https://space.ekza.io/space/1#compute-guide"),
      );
    button("Обновить список", "", load);
  } catch (error) {
    if (error.status === 401) {
      status.textContent = "Войдите, чтобы увидеть свои компьютеры.";
      button("Войти через Ekza", "Один аккаунт для Kepos, Space и Hub", () => location.assign(login));
    } else {
      status.textContent = "Не удалось проверить вход.";
      button("Попробовать снова", "", load);
    }
  } finally {
    busy = false;
  }
}
addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
load();
