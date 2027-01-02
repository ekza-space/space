import { MODEL } from "../teachers/model.mjs";

const kitten = typeof __COMPUTE_KITTEN__ === "string" ? __COMPUTE_KITTEN__ : "";
export const dashboard = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ekza Compute · GPU</title><link rel="icon" href="data:,"><link rel="stylesheet" href="/panel.css">
<script src="/panel.js" defer></script></head>
<body><header><strong>ekza <span>Compute</span></strong>
<select id="lang" aria-label="Language"><option value="ru">RU</option><option value="en">EN</option><option value="zh">中文</option></select>
<a id="account" target="_blank" rel="noreferrer"></a></header>
<main><section class="summary">
<div class="ring">${kitten ? '<img alt="" src="' + kitten + '">' : ""}</div>
<div><small id="scoreLabel"></small><b id="score">—</b><div id="earned"></div></div>
<dl><div><dt id="gpuLabel"></dt><dd id="gpu">—</dd></div><div><dt id="testLabel"></dt><dd id="test">—</dd></div></dl>
</section>
<section class="panel">
<div class="line"><small id="device">Orbit Kitten</small><span id="status"></span></div>
<h1 id="title">Ekza Compute</h1><p id="description"></p>
<div id="setup" hidden>
<label id="nameLabel" for="name"></label>
<input id="name" maxlength="40" value="My GPU" spellcheck="false">
<div class="check"><input id="telemetry" type="checkbox"><label id="share" for="telemetry"></label>
<input type="number" id="gpuIndex" aria-label="NVIDIA GPU" min="0" max="15" value="0" hidden></div></div>
<div id="pairing" hidden><div class="line"><code id="code"></code><button id="copy"></button></div>
<p id="expires"></p><p id="digest"></p></div>
<p id="feedback" role="alert"></p>
<div id="buttons"></div>
<div class="line bottom"><span>${MODEL}</span><button id="unlink" hidden></button></div>
</section>
<section id="library" class="panel" hidden></section>
<p id="notice"></p>
</main><footer><span id="privacy"></span><button id="quit"></button></footer></body></html>`;

export const styles = `
:root{color-scheme:dark;font:15px/1.55 system-ui,sans-serif;color:#f1f5f0;background:#101413;--mint:#82f6c9;--line:#36423d}
*{box-sizing:border-box}
[hidden]{display:none!important}
body{max-width:820px;width:calc(100% - 32px);margin:auto}
header,footer,.line,.check,#buttons,.summary,dl{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
header{height:80px;border-bottom:1px solid var(--line);margin-bottom:26px}
strong{font-size:24px;letter-spacing:-.06em;margin-right:auto}
strong span{font-size:18px;font-weight:500;letter-spacing:-.03em;padding-left:9px;margin-left:6px;border-left:1px solid var(--line)}
a{color:var(--mint);font-weight:600;text-decoration:none}
button,input,select,.button{border:1px solid #48574f;background:#202924;border-radius:12px;font:inherit;color:inherit;padding:10px 16px}
button,select,.button{cursor:pointer;font-weight:630}
select{padding:7px}
button:hover,a:hover,select:hover{border-color:var(--mint);color:var(--mint)}
:focus-visible{outline:2px solid #e6c6ff;outline-offset:3px}
button:disabled,.button[aria-disabled=true]{opacity:.55;cursor:wait;pointer-events:none}
.primary,.primary:hover{color:#0e241a;background:var(--mint);border:0}
.primary:hover{background:#b4ffdf}
.summary,.panel{padding:clamp(20px,4vw,36px);border:1px solid var(--line);border-radius:24px;background:#1a201e;margin-bottom:16px}
.summary{background:radial-gradient(ellipse at 12% 65%,#26534866,transparent 58%),linear-gradient(125deg,#142621,#191e1c);gap:22px}
.ring{position:relative;width:115px;height:115px;border:1px solid #78f3be77;border-radius:100%;background:radial-gradient(#82ffca40,#11262160);box-shadow:0 0 0 7px #52ac8e12}
.ring:after{content:"";position:absolute;inset:30px -14px;transform:rotate(-25deg);border-radius:50%;border:1px solid #9af9d785;border-top-color:transparent}
img{width:100%;height:100%;object-fit:contain}
small,dt,#earned,.bottom,#status,footer,#notice,#expires,#digest{font-size:13px;font-weight:550;color:#aabfb6}
small,#status{color:var(--mint);overflow-wrap:anywhere}
#score{display:block;color:#f3fff9;font-size:clamp(34px,6vw,54px);line-height:1.26;letter-spacing:-.05em;overflow-wrap:anywhere}
dl{margin:0 0 0 auto;gap:30px}dd{font-size:23px;margin:2px 0 0;font-weight:640}
.line,footer{justify-content:space-between}
h1{font-size:clamp(23px,3vw,31px);line-height:1.2;letter-spacing:-.04em;margin:19px 0 10px}
p{margin:8px 0;color:#c0cdc6;max-width:72ch;overflow-wrap:anywhere}
#feedback{color:#ffcca0}
#feedback:empty{display:none}
#buttons{margin:24px 0 12px}
#nameLabel{display:block;font-weight:600;margin:22px 0 8px}
input{background:#101615;max-width:100%;font-size:16px}
#name{width:320px}
.check{margin:14px 0;gap:9px;font-size:14px}
.check label{flex:1}
input[type=checkbox]{width:20px;height:20px;accent-color:var(--mint);margin:0}
#gpuIndex{width:82px}
#pairing{background:#101614;border-radius:14px;padding:18px;margin:18px 0 0}
code{font:650 clamp(16px,4vw,25px) monospace;color:var(--mint)}
.bottom,footer{border-top:1px solid var(--line);margin-top:24px;padding-top:15px}
footer{padding-bottom:18px}footer span{flex:1;min-width:170px}
#unlink,#quit{font-size:14px;background:none;border:0;padding:7px 0;color:#f8bcac}
@media(max-width:640px){.summary{gap:16px}.ring{width:74px;height:74px}.ring:after{inset:16px -10px}
dl{width:100%;margin:0;gap:12px}dl div{flex:1}dd{font-size:19px}header{font-size:13px;gap:8px;min-height:64px;height:auto;padding:14px 0;margin-bottom:15px}
strong{font-size:20px}strong span{font-size:15px;padding-left:6px;margin-left:2px}
#buttons>*{text-align:center;flex:1 1 155px}.line{gap:6px}#copy{font-size:13px;padding:6px}}
`;

// Sent as a standalone same-origin script. Keep the function self-contained
// and use textContent for every server-provided value.
export function browser(modelLibrary) {
  const $ = (id) => document.getElementById(id);
  const grant = location.hash.slice(1) || sessionStorage.getItem("grant");
  history.replaceState(null, "", "/");
  if (grant) sessionStorage.setItem("grant", grant);
  const lang = $("lang");
  lang.value = sessionStorage.getItem("lang") || /^(ru|zh)/.exec(navigator.language)?.[1] || "en";
  const t = (ru, en, zh) => (lang.value === "ru" ? ru : lang.value === "zh" ? zh : en);
  const set = (id, value) => {
    $(id).textContent = value;
  };
  const display = (id, show) => {
    $(id).hidden = !show;
  };
  const format = (n, unit = "") => (Number.isSafeInteger(n) && n >= 0 ? n.toLocaleString(lang.value) + unit : "—");
  const setupLink = () => "https://space.ekza.io/compute?lang=" + lang.value;
  let latest = {},
    lastView = "",
    waiting = "",
    timer,
    quit = false,
    fault = "";

  function button(label, action, primary = false) {
    const link = action.startsWith("https://");
    const b = document.createElement(link ? "a" : "button");
    b.className = "button" + (primary ? " primary" : "");
    b.textContent = label;
    if (link) {
      b.href = action;
      b.target = "_blank";
      b.rel = "noreferrer";
    } else {
      b.onclick = () => send(action);
    }
    $("buttons").append(b);
  }

  const renderLibrary = modelLibrary({ $, t, send, format });

  function render() {
    const { configured, device: d, running, code, model, downloaded } = latest;
    const pending = d?.state === "pending";
    const busy = waiting || latest.busy;
    const error = fault || latest.error;
    const offline = error === "network" || error === "local";
    const paired = d && !pending;
    const paused = d?.state === "paused";
    const review = d?.state === "review" || !d?.approved;
    const states = {
      review: t("На проверке", "In review", "审核中"),
      paired: t("Нужен тест", "Test needed", "需要测试"),
      active: t("Есть допуск", "Approved", "已批准"),
      paused: t("Пауза", "Paused", "已暂停"),
      pending: t("Ожидаем привязки", "Waiting for link", "等待绑定"),
    };
    document.documentElement.lang = lang.value;
    set("account", t("Кабинет ↗", "Account ↗", "账户 ↗"));
    $("account").href = setupLink();
    set("scoreLabel", t("Очки устройства", "Device points", "设备积分"));
    set("score", format(d?.replies));
    set("earned", t("1 за принятый результат", "1 per accepted result", "每个已接受结果 1 分"));
    set("gpuLabel", t("Загрузка GPU", "GPU load", "GPU 负载"));
    set("gpu", offline ? "—" : format(d?.gpuPercent, "%"));
    set("testLabel", t("Тест", "Local test", "本地测试"));
    set("test", format(d?.testMs, t(" мс", " ms", " 毫秒")));
    set("device", d?.name || "Orbit Kitten");
    set(
      "status",
      offline
        ? t("Нет связи", "Disconnected", "连接中断")
        : states[d?.state] || t("На этом компьютере", "This computer", "本机")
    );
    set(
      "notice",
      t(
        "В кабинете видны очки всего аккаунта. Учитываются и проверки оператора. Локальный тест и время в сети очков не дают. Выплат и токенов нет.",
        "Your account shows all points. Operator probes count. Local tests and time online earn nothing. No payments or tokens.",
        "账户显示总积分，包括运营方的测试。本地测试和在线时长不计分。无付款或代币。"
      )
    );
    set(
      "privacy",
      t(
        "Закрытие вкладки не останавливает программу.",
        "Closing this tab leaves the app running.",
        "关闭标签页不会停止程序。"
      )
    );
    set("quit", t("Завершить работу", "Quit Compute", "退出 Compute"));
    set("unlink", t("Отвязать", "Unlink", "解绑"));
    set("nameLabel", t("Имя компьютера латиницей", "Computer name (Latin letters)", "设备名称（拉丁字母）"));
    set("share", t("Показывать общую загрузку NVIDIA", "Report total NVIDIA GPU load", "上报 NVIDIA GPU 总负载"));
    display("setup", !configured && model === "ready" && error !== "config" && !quit);
    display("unlink", configured && !quit);
    display("pairing", pending && code && !quit);
    if (pending && code) {
      set("code", code);
      set("copy", t("Копировать", "Copy code", "复制"));
      set(
        "expires",
        t("Код действует до ", "Code expires at ", "截至 ") +
          new Date(latest.expiresAt * 1000).toLocaleTimeString(lang.value)
      );
      set("digest", t("Отпечаток", "Model digest", "模型摘要") + " · " + d.digest);
    }
    const errors = {
      invalid: t(
        "До 40 символов. Начните с латинской буквы или цифры. Номер GPU от 0 до 15.",
        "Start with a letter or digit. Use up to 40 ASCII characters and GPU index 0–15.",
        "设备名限40个英文字符，以字母或数字开头。GPU 编号为 0 至 15。"
      ),
      config: t(
        "Не удалось прочитать профиль устройства. Откройте программу заново под тем же пользователем.",
        "Could not read the device profile. Reopen as the same user.",
        "无法读取设备配置，请使用原用户重启。"
      ),
      network: t(
        "Сервер недоступен. Показаны последние данные.",
        "Server unavailable. Showing last known data.",
        "服务器暂不可用。显示上次数据。"
      ),
      access: t(
        "Доступ отозван или истёк. Отвяжите устройство перед повторным подключением.",
        "Access revoked or expired. Unlink before reconnecting.",
        "授权已撤销或过期，请解绑并重新连接。"
      ),
      model: t(
        "Проверьте Ollama, модель и свободную память GPU.",
        "Check Ollama, the installed model and available GPU memory.",
        "请检查 Ollama、模型和 GPU 显存。"
      ),
      occupied: t(
        "Видеокарта занята. Завершите другую задачу.",
        "GPU busy. Wait for the other job to finish.",
        "GPU 正忙，请等待其他任务完成。"
      ),
      owner: t("Возобновите работу в кабинете Ekza.", "Resume from your Ekza account.", "请在账户中恢复。"),
      state: t(
        "Состояние изменилось. Обновите данные.",
        "State changed. Refresh and retry.",
        "状态已更改，请刷新重试。"
      ),
      local: t(
        "Нет связи с программой. Откройте ссылку из окна запуска.",
        "Cannot reach the app. Open the link in the launcher window.",
        "无法连接程序，请打开启动窗口的链接。"
      ),
    };
    set(
      "feedback",
      error && !quit
        ? errors[error] ||
            t(
              "Не удалось выполнить действие. Повторите попытку.",
              "Action failed. Please retry.",
              "操作失败，请重试。"
            )
        : ""
    );
    const key = [
      lang.value,
      configured,
      d?.state,
      d?.approved,
      d?.testMs,
      running,
      code,
      model,
      error,
      busy,
      quit,
    ].join("/");
    const changed = lastView !== key;
    if (changed) $("buttons").replaceChildren();
    lastView = key;
    const add = (...args) => {
      if (changed) button(...args);
    };
    const screen = (a, b) => {
      set("title", a);
      set("description", b);
    };
    const check = () => add(t("Проверить", "Check again", "重新检查"), "check", true);
    if (quit) {
      screen(
        t("Завершаем работу", "Shutting down", "正在退出"),
        t("Дождитесь закрытия программы.", "Wait for the launcher to finish.", "请等待程序退出。")
      );
      display("quit", false);
      set("privacy", "");
    } else if (error === "local" || error === "config") {
      screen("Ekza Compute", "");
      add(t("Повторить", "Retry", "重试"), "status", true);
    } else if (!configured) {
      if (model === "offline") {
        screen(
          t("Запустите Ollama", "Start Ollama", "请启动 Ollama"),
          t(
            "Проверим модель на этом компьютере через порт 11434.",
            "We check for a local model on port 11434.",
            "通过端口 11434 检查本地模型。"
          )
        );
        check();
        add(t("Скачать Ollama ↗", "Get Ollama ↗", "下载 Ollama ↗"), "https://ollama.com/download");
      } else if (model === "incompatible") {
        screen(
          t("Проверьте модель", "Check the model", "请检查模型"),
          t("Не удалось подтвердить локальную сборку. Проверьте её в Ollama и повторите проверку.",
            "Could not verify this local build. Review it in Ollama and check again.",
            "无法验证本地版本。请在 Ollama 中检查并重试。")
        );
        check();
      } else if (model === "failed") {
        screen(
          t("Модель не загрузилась", "Download failed", "下载失败"),
          t("Проверьте интернет и место на диске. Затем повторите проверку Ollama.", "Check the connection and free disk space, then check Ollama again.", "请检查网络连接和剩余空间，然后重新检查 Ollama。")
        );
        check();
      } else if (model === "missing") {
        screen(
          t("Установите модель", "Install the model", "安装模型"),
          t(
            "Для Orbit Kitten нужна Gemma 4. Размер загрузки — около 18 ГБ.",
            "Orbit Kitten needs Gemma 4. The download is about 18 GB.",
            "Orbit Kitten 需要 Gemma 4。下载约为 18 GB。"
          )
        );
        add(t("Скачать через Ollama", "Download with Ollama", "使用 Ollama 下载"), "pull", true);
      } else if (model === "downloading") {
        screen(
          t("Загружаем модель…", "Downloading model…", "正在下载模型…"),
          format(Math.floor(downloaded / 1048576), " MiB")
        );
        add(t("Отменить", "Cancel", "取消"), "cancel");
      } else if (model === "ready") {
        screen(
          t("Подключите видеокарту", "Connect your GPU", "连接 GPU"),
          t(
            "Модель найдена. Ollama выберет видеокарту. Укажите имя, которое узнаете в кабинете Ekza.",
            "Model found. Ollama selects the GPU. Choose a name you will recognize in your Ekza account.",
            "已检测到模型。Ollama 将选择 GPU。请为设备命名。"
          )
        );
        add(t("Получить код", "Get a device code", "获取设备码"), "connect", true);
      } else {
        screen(t("Проверяем Ollama…", "Checking Ollama…", "检查 Ollama…"), "");
        check();
      }
    } else if (!paired) {
      screen(
        t("Привяжите компьютер", "Link this computer", "绑定此电脑"),
        t(
          "Введите код только в своём кабинете Ekza. Сверьте имя и отпечаток модели.",
          "Enter the code only in your own Ekza account. Compare the name and model digest.",
          "仅在自己的 Ekza 账户中输入验证码。核对名称和模型摘要。"
        )
      );
      if (code)
        add(
          t("Ввести код в Ekza ↗", "Enter code in Ekza ↗", "在 Ekza 输入设备码 ↗"),
          setupLink() + "#pair",
          true
        );
      else if (error !== "access") add(t("Получить код", "Get a device code", "获取设备码"), "connect", true);
      add(t("Обновить", "Refresh", "刷新"), "status");
    } else if (paused) {
      screen(
        t("Приём задач на паузе", "Sharing paused", "已暂停任务"),
        t(
          "Если пауза включена в кабинете, снимите её там.",
          "If you paused from your account, resume there.",
          "如果在账户中暂停，请在那里恢复。"
        )
      );
      add(t("Возобновить", "Resume", "恢复"), "resume", true);
    } else if (d.testMs === null) {
      screen(
        t("Проверьте видеокарту", "Test your GPU", "测试 GPU"),
        t(
          "Orbit Kitten ответит на тестовое приветствие. На сервер отправим только время ответа.",
          "Orbit Kitten answers a sample greeting. Only the response time is reported.",
          "Orbit Kitten 将回答测试问候，仅上报响应时间。"
        )
      );
      add(t("Запустить тест", "Run test", "运行测试"), "test", true);
    } else {
      screen(
        review
          ? t("Ожидаем допуска", "Awaiting approval", "等待批准")
          : running
            ? t("Обработчик запущен", "Worker running", "已启动")
            : t("Можно начать", "Ready to start", "准备就绪"),
        review
          ? t(
              "До одобрения Ekza задачи и очки недоступны. Можно включить ожидание заранее. Инструкции по допуску есть в кабинете.",
              "Jobs and points require Ekza approval. Start waiting now and request access from your account.",
              "任务及积分需经 Ekza 批准。可提前启动等待并在账户中申请。"
            )
          : t(
              "Видеокарта будет отвечать на обращения к Orbit Kitten в общем чате.",
              "The GPU handles messages to Orbit Kitten in public chat.",
              "GPU 将处理公共聊天中发给 Orbit Kitten 的消息。"
            )
      );
      if (!running)
        add(
          review ? t("Начать ожидание", "Start waiting", "启动等待") : t("Запустить", "Start sharing", "开始共享"),
          "start",
          true
        );
      if (running) add(t("Пауза", "Pause", "暂停"), "pause", true);
    }
    if (running && !quit) add(t("Остановить", "Stop", "停止"), "stop");
    if (busy)
      set(
        "title",
        busy === "test" ? t("Проверяем GPU…", "Testing GPU…", "测试 GPU…") : t("Подождите…", "Working…", "处理中…")
      );
    document.querySelectorAll("#buttons button, #copy, #unlink, #quit").forEach((el) => {
      const locked = latest.fetching && el.id !== "quit" && !(el.parentElement.id === "buttons" && model === "downloading");
      el.disabled = !!busy || !!locked || quit;
    });
    renderLibrary(latest, busy, quit);
  }

  let revision = 0;
  async function send(action, poll = false, item = "orbit") {
    if (waiting || quit || (poll && document.hidden)) return;
    if (
      action === "disconnect" &&
      !confirm(
        t(
          "Отвязать устройство? Очки сохранятся в аккаунте.",
          "Unlink this device? Account points are kept.",
          "解绑设备？账户积分将保留。"
        )
      )
    )
      return;
    if (action === "pull") {
      const choice = latest.library?.find((row) => row.id === item);
      if (!choice || choice.state !== "missing") return;
      const size = choice.gb.toLocaleString(lang.value) + t(" ГБ", " GB", " GB");
      const question = t(
        "Скачать через Ollama на этот компьютер?",
        "Download to this computer with Ollama?",
        "通过 Ollama 下载到本机？"
      );
      const warning = latest.freeGB < choice.gb
        ? "\n" + t(
            "Места может не хватить. На диске стандартной папки Ollama свободно около ",
            "Check disk space. Estimated free space on the default Ollama drive · ",
            "可用空间可能不足。Ollama 默认磁盘剩余约 "
          ) + latest.freeGB.toLocaleString(lang.value) + t(" ГБ.", " GB.", " GB。")
        : "";
      if (!confirm(choice.tag + " · ≈ " + size + warning + "\n\n" + question)) return;
    }
    if (
      action === "quit" &&
      (latest.running || latest.fetching) &&
      !confirm(t("Остановить работу и выйти?", "Stop and quit?", "停止并退出？"))
    )
      return;
    const message = { action };
    if (action === "pull") message.item = item;
    if (action === "pull" || action === "disconnect") message.confirm = true;
    if (action === "connect" && !latest.configured) {
      message.name = $("name").value.trim();
      if ($("telemetry").checked) message.index = $("gpuIndex").valueAsNumber;
    }
    const rev = ++revision;
    clearTimeout(timer);
    if (!poll) {
      waiting = action;
      fault = "";
      render();
    }
    try {
      const result = await fetch("/control", {
        method: "POST",
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "origin",
        headers: { "Content-Type": "application/json", "X-Ekza-Local": grant },
        body: JSON.stringify(message),
      });
      if (!result.ok) throw Error();
      const data = await result.json();
      if (rev !== revision) return;
      latest = data;
      if (data.closing) {
        quit = true;
        sessionStorage.removeItem("grant");
      }
      if (!poll || fault === "local" || (fault === "network" && !data.error)) fault = "";
      if (!poll && data.error) fault = data.error;
      if (data.device && data.device.state !== "pending" && fault === "access") fault = "";
    } catch {
      if (rev === revision) fault = "local";
    } finally {
      if (rev === revision) {
        waiting = "";
        render();
        if (!quit) {
          if (!fault && !latest.configured && latest.model === "unknown") void send("check");
          else if (latest.configured || latest.fetching || fault === "local")
            timer = setTimeout(
              () => send("status", true),
              latest.fetching ? 1200 : latest.code ? 3500 : 12000
            );
        }
      }
    }
  }
  $("telemetry").onchange = () => display("gpuIndex", $("telemetry").checked);
  $("unlink").onclick = () => send("disconnect");
  $("quit").onclick = () => send("quit");
  $("copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(latest.code);
      set("copy", "✓");
    } catch {
      window.getSelection().selectAllChildren($("code"));
    }
  };
  lang.onchange = () => {
    sessionStorage.setItem("lang", lang.value);
    render();
  };
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void send("status", true);
  });
  void send("status");
}
