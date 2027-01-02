export const libraryStyles = `
#library h2{margin:0;font-size:21px;letter-spacing:-.03em}
#library p,#library button{font-size:14px}
#library .model{display:grid;grid-template-columns:1fr auto;align-items:center;gap:12px;padding:17px 0;border-top:1px solid var(--line)}
#library .model:last-child{padding-bottom:0}
#library h3{margin:0;font-size:16px;line-height:1.4}
#library .model p{margin:3px 0}
#library .tag{font:13px/1.5 monospace;overflow-wrap:anywhere}
#library .hint{color:#aabfb6;font-size:13px;margin:6px 0 16px}
#library progress{width:136px;max-width:100%;height:8px;accent-color:var(--mint)}
#library .state{display:grid;justify-items:end;gap:5px;text-align:right}
#library [data-warning]{color:#ffcca0}
@media(max-width:640px){#library .model{grid-template-columns:1fr}#library .state{justify-items:start;text-align:left}}
`;

// Executed only in the local browser. All links point to the public model
// cards. The only parameter sent back to the launcher is a catalog ID.
export function modelLibrary({ $, t, send, format }) {
  const section = $("library");
  const create = (parent, tag, text, cls) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    parent.append(node);
    return node;
  };
  const top = create(section, "div", "", "line");
  const title = create(top, "h2");
  const refresh = create(top, "button");
  refresh.onclick = () => send("check");
  const hint = create(section, "p", "", "hint");
  const rows = new Map();

  return (data, busy, quit) => {
    const { library, fetching, running, downloaded } = data;
    section.hidden = !library || quit;
    if (section.hidden) return;
    title.textContent = t("Библиотека моделей", "Model library", "模型库");
    refresh.textContent = t("Проверить модели", "Check models", "检查模型");
    refresh.disabled = !!(busy || fetching);
    hint.textContent = running
      ? t("Для загрузки остановите обработчик.", "Stop the worker before downloading.", "下载前请停止工作进程。")
      : t(
          "Загрузки через Ollama. Размеры примерные. Установка не меняет модель котика.",
          "Downloads use Ollama. Sizes are estimates. Installing a model leaves Orbit Kitten’s settings unchanged.",
          "通过 Ollama 下载。大小为估算值。安装模型不会更改 Orbit Kitten 的设置。"
        );
    const roles = {
      orbit: t("Для Orbit Kitten · обязательная", "Required for Orbit Kitten", "Orbit Kitten 必需"),
      studio: t("Локальные персонажи и демо Kepos", "Local characters and Kepos demos", "本地角色和 Kepos 演示"),
      mlx: t("Личный Kepos · Apple Silicon", "Personal Kepos · Apple Silicon", "个人 Kepos · Apple Silicon"),
    };
    const labels = {
      unknown: t("Нужна проверка", "Check models to start", "请先检查"),
      offline: t("Запустите Ollama", "Start Ollama", "请启动 Ollama"),
      ready: t("Установлена", "Installed", "已安装"),
      unsupported: t("Только Apple Silicon", "Apple Silicon only", "仅支持 Apple Silicon"),
      incompatible: t("Проверьте сборку в Ollama", "Check the build in Ollama", "请检查 Ollama 中的版本"),
      missing: t("Не установлена", "Not installed", "未安装"),
      downloading: format(Math.floor(downloaded / 1048576), " MiB"),
      failed: t("Проверьте сеть и место на диске", "Check connection and free space", "请检查网络和磁盘空间"),
    };
    for (const { id, tag, state, gb } of library) {
      if (!rows.has(id)) {
        const row = create(section, "div", "", "model");
        const info = create(row, "div");
        const name = create(info, "h3");
        const role = create(info, "p");
        const link = create(info, "a", tag + " ↗", "tag");
        link.href = "https://ollama.com/library/" + tag;
        link.rel = "noreferrer";
        link.target = "_blank";
        const controls = create(row, "div", "", "state");
        const label = create(controls, "small");
        const progress = create(controls, "progress");
        const button = create(controls, "button");
        button.dataset.item = id;
        rows.set(id, { name, role, label, progress, button });
      }
      const { name, role, label, progress, button } = rows.get(id);
      const variant = { orbit: "Gemma 4 · 26B Q4", studio: "Gemma 3 · 4B", mlx: "Gemma 4 · 26B MLX" }[id];
      name.textContent = variant + " · ≈ " + gb.toLocaleString(document.documentElement.lang) + t(" ГБ", " GB", " GB");
      role.textContent = roles[id];
      label.textContent = labels[state];
      label.toggleAttribute("data-warning", state === "failed" || state === "incompatible");
      const cancel = fetching === id;
      progress.hidden = !cancel;
      if (cancel) {
        progress.setAttribute("aria-label", variant);
        progress.max = gb * 1e9;
        if (downloaded > 0) progress.value = Math.min(downloaded, progress.max);
        else progress.removeAttribute("value");
      }
      button.hidden = state !== "missing" && !cancel;
      button.disabled = !!(busy || running || (fetching && !cancel));
      button.textContent = cancel ? t("Отменить", "Cancel", "取消") : t("Скачать", "Download", "下载");
      button.setAttribute("aria-label", button.textContent + " " + variant);
      button.onclick = () => cancel ? send("cancel") : send("pull", false, id);
    }
  };
}
