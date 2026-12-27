import { account, session } from "./browser.mjs";

const modes = { private: "Только я", friends: "Друзья", community: "Сообщество" };
const node = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
const action = (text, handler, cls = "minor") => {
  const n = node("button", text, cls);
  n.type = "button";
  n.onclick = handler;
  return n;
};
function note(text) {
  return node("p", text, "help");
}
const format = (code) => code.toUpperCase().replace(/[- ]/g, "");
function modesField(initial) {
  const field = node("div", null, "modes");
  const choices = node("div", null, "choice");
  const hint = note();
  const descriptions = {
    private: "Другие пользователи не увидят этот компьютер.",
    friends: "Приглашённые друзья смогут задавать вопросы в чате без истории.",
    community:
      "Любой вошедший в Kepos сможет использовать этот компьютер. Имя устройства будет видно в общем списке.",
  };
  let mode = initial;
  const set = (value) => {
    mode = value;
    for (const el of choices.children) el.setAttribute("aria-pressed", String(el.value === mode));
    hint.textContent = descriptions[value];
  };
  for (const [key, name] of Object.entries(modes)) {
    const option = action(name, () => set(key));
    option.value = key;
    choices.append(option);
  }
  set(mode);
  field.append(choices, hint);
  return { field, value: () => mode };
}
export function manager(panel, status, home) {
  let version = 0;
  const open = (title) => {
    version++;
    panel.closest("section").classList.add("detail");
    panel.replaceChildren(action("← К компьютерам", home));
    status.textContent = title;
    document.getElementById("picker").scrollTop = 0;
  };
  const error = node("p", null, "warning");
  error.setAttribute("role", "alert");
  async function run(btn, task) {
    const current = version;
    error.textContent = "";
    btn.disabled = true;
    try {
      await task(current);
    } catch (e) {
      if (current !== version) return;
      error.textContent =
        e.status === 429
          ? "Слишком много попыток. Подождите минуту."
          : e.status === 401
            ? "Войдите в Ekza ещё раз."
            : e.status === 404 || e.status === 400
              ? "Проверьте код или обновите список. Код действует пять минут."
              : "Нет связи. Проверьте подключение и повторите.";
    } finally {
      btn.disabled = false;
    }
  }
  function enter(pair) {
    open(pair ? "Подключить GPU" : "Приглашение от друга");
    const current = version;
    if (pair) {
      const link = node("a", "↓ Скачать kepos-gpu.mjs", "download");
      link.href = "/kepos-gpu.mjs";
      link.download = "kepos-gpu.mjs";
      panel.append(
        note(
          "1. На компьютере с видеокартой установите Node.js 22.13+ и Ollama. Загрузите модель, если её ещё нет.",
        ),
        node("code", "ollama pull gemma4:26b-a4b-it-q4_K_M"),
        link,
        note("2. В папке загрузки запустите программу. Можно заменить имя компьютера и порт Ollama."),
        node("code", 'node kepos-gpu.mjs "My GPU" 11434'),
        note(
          "3. Введите код с экрана своего компьютера. Не вводите чужой код. Переписка будет храниться на этом компьютере.",
        ),
      );
    } else
      panel.append(note("Введите одноразовый код приглашения. Доступ привяжется к вашему аккаунту Ekza."));
    const input = node("input");
    input.type = "text";
    input.autocomplete = "off";
    input.autocapitalize = "characters";
    input.spellcheck = false;
    input.maxLength = 13;
    input.placeholder = "XXXXX-XXXXX";
    input.setAttribute("aria-label", pair ? "Код компьютера" : "Код приглашения");
    const mode = modesField("private");
    const submit = action(
      pair ? "Подключить" : "Принять приглашение",
      () =>
        run(submit, async () => {
          const code = format(input.value);
          if (!/^[A-HJ-NP-Z2-9]{10}$/.test(code)) {
            error.textContent = "Код состоит из десяти букв и цифр.";
            return;
          }
          const value = mode.value();
          const result = await account(pair ? "pair" : "accept", pair ? { code, mode: value } : { code });
          if (version !== current) return;
          if (!pair) return home();
          status.textContent = "Подтвердите на компьютере";
          panel.replaceChildren(
            note(result.label + " · " + modes[value]),
            note(
              "Сверьте аккаунт и доступ в терминале. Если всё верно, введите YES и оставьте программу открытой. Для повторного запуска используйте ту же команду.",
            ),
            action("К списку", home),
            error,
          );
          const until = Date.now() + 300000;
          while (version === current && Date.now() < until) {
            await new Promise((resolve) => setTimeout(resolve, 3000));
            if (version !== current) return;
            const list = await account("devices");
            if (version === current && list.devices.some((d) => d.id === result.id && d.online))
              return home();
          }
          if (version === current)
            error.textContent = "Нет подтверждения. Проверьте терминал и обновите список.";
        }),
      "main",
    );
    input.onkeydown = (e) => {
      if (e.key === "Enter") submit.click();
    };
    panel.append(input);
    if (pair) panel.append(mode.field);
    panel.append(submit, error);
  }
  function settings(d) {
    open("Доступ · " + d.label);
    const mode = modesField(d.mode);
    const save = action(
      "Сохранить доступ",
      () =>
        run(save, async (current) => {
          if (
            d.mode === "friends" &&
            mode.value() !== d.mode &&
            !confirm("Удалить приглашения и список друзей этого компьютера?")
          )
            return;
          await account("access", { id: d.id, mode: mode.value() });
          if (version === current) home();
        }),
      "main",
    );
    panel.append(
      mode.field,
      note(
        "Гости могут пользоваться только временным чатом. Они не видят ваших диалогов и деревьев. Общий доступ расходует ресурсы и электроэнергию компьютера.",
      ),
      save,
    );
    if (d.upgrade)
      panel.append(
        note("Для общего доступа обновите программу на компьютере. Сейчас работает только личный режим."),
      );
    if (d.mode === "friends") {
      const invite = action("Создать приглашение", () =>
        run(invite, async () => {
          const result = await account("invite", { id: d.id });
          code.textContent = result.code;
          hint.textContent =
            "Передайте код одному другу. В Kepos нужно выбрать «У меня приглашение». Код действует 5 минут, новый код отменяет предыдущий.";
        }),
      );
      const code = node("code"),
        hint = note();
      panel.append(node("h3", "Друзья"), invite, code, hint);
      for (const friend of d.friends) {
        const remove = action("Отключить @" + friend.username, () =>
          run(remove, async (current) => {
            if (!confirm("Закрыть доступ для @" + friend.username + "?")) return;
            await account("removeFriend", { id: d.id, friend: friend.id });
            if (version === current) home();
          }),
        );
        panel.append(remove);
      }
    }
    const unlink = action(
      "Отвязать компьютер",
      () =>
        run(unlink, async (current) => {
          if (
            !confirm(
              "Отключить всех от этого компьютера? База останется на диске. Повторная привязка через --new создаст отдельную библиотеку.",
            )
          )
            return;
          await account("unlink", { id: d.id });
          if (version === current) home();
        }),
      "danger",
    );
    panel.append(error, unlink);
  }
  return {
    reset() {
      version++;
      panel.closest("section").classList.remove("detail");
    },
    settings(d) {
      panel.append(action("Доступ · " + modes[d.mode || "private"] + "  →", () => settings(d)));
    },
    controls() {
      panel.append(
        action("＋ Подключить GPU", () => enter(true), "main"),
        action("У меня приглашение", () => enter(false)),
      );
    },
    group(title) {
      panel.append(node("h3", title));
    },
  };
}

export async function guestChat(device, panel, status) {
  const link = await session(device, () => location.reload());
  panel.closest("section").classList.add("detail");
  document.getElementById("picker").scrollTop = 0;
  status.textContent = "Чат без истории · " + device.label;
  const log = node("div", null, "guest-log"),
    warn = note(
      "Администратор компьютера может читать запросы и ответы. Не отправляйте личные данные. После выхода этот чат исчезнет.",
    );
  const input = node("textarea");
  input.placeholder = "Ваш вопрос";
  input.setAttribute("aria-label", "Ваш вопрос");
  input.maxLength = 2000;
  const turns = [];
  let current;
  const send = action(
    "Отправить",
    async () => {
      if (current) {
        current.abort();
        return;
      }
      const question = input.value.trim();
      if (!question) return;
      const control = (current = new AbortController());
      input.value = "";
      input.disabled = true;
      send.textContent = "Стоп";
      const message = node("p", "Модель готовит ответ…");
      log.append(node("strong", question), message);
      log.scrollTop = log.scrollHeight;
      let answer = "",
        pending = "",
        done = false;
      try {
        const response = await link.request("/temporary", { question, turns }, control.signal);
        if (!response.ok) throw Error();
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) break;
          pending += chunk.value;
          if (pending.length > 131072) throw Error();
          const lines = pending.split("\n");
          pending = lines.pop();
          for (const line of lines) {
            const event = JSON.parse(line);
            if (typeof event.text === "string") answer += event.text;
            if (event.id === "temporary") done = true;
          }
          if (answer.length > 64000) throw Error();
          const pinned = log.scrollHeight - log.scrollTop - log.clientHeight < 30;
          if (answer) message.textContent = answer + " ▏";
          if (pinned) log.scrollTop = log.scrollHeight;
        }
        if (!done || !answer) throw Error();
        message.textContent = answer;
        turns.push({ question, answer: answer.slice(0, 2500) });
        if (turns.length > 4) turns.shift();
      } catch {
        message.textContent =
          answer +
          (control.signal.aborted
            ? " · Остановлено"
            : " · Компьютер занят или ответ прерван. Повторите позже.");
        control.abort();
        input.value = question;
      } finally {
        current = null;
        input.disabled = false;
        send.textContent = "Отправить";
      }
    },
    "main",
  );
  panel.replaceChildren(
    action("← Выйти из чата", () => link.leave()),
    warn,
    log,
    input,
    send,
  );
}
