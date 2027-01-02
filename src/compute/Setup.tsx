import { useState } from "react";
import { cli, model, phase, prefersPowerShell, type Device } from "./connect";
import { Pair } from "./Pair";
import { Copy, Icon, now, t } from "./ui";

const labels = [
  t("Подготовка", "Prepare", "准备"),
  t("Привязка", "Link", "绑定"),
  t("Проверка", "Test", "测试"),
  t("Запуск", "Start", "启动"),
];

function Prepare({ windows, choose, next }: {
  windows: boolean;
  choose: (windows: boolean) => void;
  next: () => void;
}) {
  return (
    <>
      <div className="line">
        <h2>{t("Подготовьте компьютер", "Prepare your computer", "准备电脑")}</h2>
        <a className="primary" href="/ekza-compute.mjs" download="ekza-compute.mjs">
          <Icon name="download" />
          {t("Скачать", "Download", "下载")} ekza-compute.mjs
        </a>
      </div>
      <div className="platform" role="group" aria-label={t("Система компьютера", "Operating system", "操作系统")}>
        <button type="button" aria-pressed={windows} onClick={() => choose(true)}>Windows</button>
        <button type="button" aria-pressed={!windows} onClick={() => choose(false)}>macOS / Linux</button>
      </div>
      <p>
        {windows
          ? t(
              "На Windows 10 22H2 или Windows 11 (x64) установите ",
              "On Windows 10 22H2 or Windows 11 (x64), install ",
              "在 Windows 10 22H2 或 Windows 11（x64）上安装 ",
            )
          : t("На macOS или Linux установите ", "On macOS or Linux, install ", "在 macOS 或 Linux 上安装 ")}
        <a href="https://nodejs.org/en/download" target="_blank" rel="noreferrer">
          Node.js 22.13+
        </a>
        {t(" и запустите ", " and start ", " 并启动 ")}
        <a href={windows ? "https://ollama.com/download/windows" : "https://ollama.com/download"} target="_blank" rel="noreferrer">
          Ollama
        </a>
        .{" "}
        {windows
          ? t(
              "В Проводнике откройте папку со скачанным файлом. Зажмите Shift и нажмите правой кнопкой по пустому месту. Выберите «Открыть в терминале» или «Открыть окно PowerShell здесь». Права администратора не нужны.",
              "In File Explorer, open the download folder. Shift + right-click empty space and choose “Open in Terminal” or “Open PowerShell window here”. Run the commands as a standard user.",
              "在文件资源管理器中打开下载文件所在的文件夹。按住 Shift 并右键单击空白处，选择“在终端中打开”或“在此处打开 PowerShell 窗口”。使用普通用户身份运行命令。",
            )
          : t(
              "Откройте терминал в папке со скачанным файлом.",
              "Open a terminal in the folder containing the download.",
              "在下载文件所在目录打开终端。",
            )}
      </p>
      <h3>{t("Загрузите модель", "Download the model", "下载模型")}</h3>
      <Copy value={"ollama pull " + model} />
      <h3>{t("Получите код подключения", "Get a device code", "获取设备码")}</h3>
      <Copy value={cli + " connect"} />
      <details>
        <summary>
          {t("Свой порт, номер GPU и имя", "Custom port, GPU index and name", "自定义端口、GPU 编号和名称")}
        </summary>
        <p>
          {t(
            "При первом подключении вместо команды выше можно использовать такой вариант.",
            "For the first connection you can use this example instead of the command above.",
            "首次连接时，可用以下示例代替上一条命令。",
          )}
        </p>
        <p>
          {t(
            "Параметр --gpu 0 передаёт процент общей загрузки первой карты NVIDIA. Для работы модели устройство выбирает Ollama.",
            "--gpu 0 shares total utilization of the first NVIDIA card. Ollama selects the hardware for the model.",
            "--gpu 0 会上报首块 NVIDIA 显卡的总负载。运行模型的设备由 Ollama 选择。",
          )}
        </p>
        <Copy value={cli + " connect --port 11434 --gpu 0 --name Studio"} />
      </details>
      <button className="next primary" onClick={next}>
        {t("Ввести код", "Enter code", "输入设备码")}
        <Icon name="next" />
      </button>
    </>
  );
}

function Run({ device, refresh }: { device: Device; refresh: () => void }) {
  const state = phase(device, now());
  if (state === "test")
    return (
      <>
        <h2>{t("Запустите локальный тест", "Run a local test", "运行本地测试")}</h2>
        <p>
          <strong>{device.name}</strong> ·{" "}
          {t(
            "На этом же компьютере выполните команду. Orbit Kitten ответит на тестовое приветствие без доступа к чату. На сервер уйдёт только время в миллисекундах.",
            "Run this command on the same computer. Orbit Kitten answers a sample greeting without accessing chat. The test only reports elapsed milliseconds.",
            "在同一台电脑上运行以下命令。Orbit Kitten 将回答模拟问候，不会访问聊天。测试仅上报耗时（毫秒）。",
          )}
        </p>
        <Copy value={cli + " test"} />
        <button className="next secondary" onClick={refresh}>
          <Icon name="refresh" />
          {t("Проверить результат", "Check result", "检查结果")}
        </button>
      </>
    );
  if (state !== "review" && state !== "offline") return null;
  return (
    <>
      <h2>
        {state === "review"
          ? t("Ожидаем допуска", "Awaiting approval", "等待批准")
          : t("Запустите обработчик", "Start your worker", "启动工作进程")}
      </h2>
      <p>
        {device.name} · {t("Тест", "Test", "测试")} {device.testMs} {t("мс", "ms", "毫秒")}
      </p>
      {state === "review" && (
        <p>
          {t(
            "Задачи из общего чата поступят только после одобрения командой Ekza. Можно запустить обработчик заранее. Он дождётся допуска.",
            "Public chat jobs require approval by the Ekza team. You can start the worker now and it will wait for approval.",
            "公共聊天任务须经 Ekza 团队批准。可提前启动工作进程，等待审核。",
          )}
        </p>
      )}
      <Copy value={cli + " start"} />
      <p>
        {t(
          "Оставьте терминал открытым. Чтобы остановить процесс, нажмите Ctrl+C.",
          "Leave the terminal open. Press Ctrl+C to stop the process.",
          "保持终端开启。按 Ctrl+C 可停止进程。",
        )}
      </p>
      {state === "review" && (
        <details>
          <summary>{t("Как запросить допуск", "How to request approval", "如何申请批准")}</summary>
          <p>
            {t(
              "Укажите только ID устройства и модель видеокарты в ",
              "Include only the device ID and GPU model in a ",
              "仅提供设备 ID 和显卡型号，提交到 ",
            )}
            <a href="https://github.com/ekza-space/space/issues/new" target="_blank" rel="noreferrer">
              {t("публичной заявке GitHub", "public GitHub issue", "公开的 GitHub 工单")}
            </a>
            .{" "}
            {t(
              "Никогда не публикуйте код подключения, ключи или файлы конфигурации.",
              "Never post a pairing code, credentials or configuration files.",
              "切勿公开设备码、密钥或配置文件。",
            )}
          </p>
          <Copy value={device.id} label={t("ID устройства", "Device ID", "设备 ID")} />
        </details>
      )}
    </>
  );
}

export function Setup({
  accountId,
  device,
  pair,
  change,
  paired,
  refresh,
}: {
  accountId?: string;
  device?: Device;
  pair: boolean;
  change: (pair: boolean) => void;
  paired: (device: Device) => void;
  refresh: () => void;
}) {
  const [windows, choose] = useState(() => prefersPowerShell(navigator.userAgent));
  const step = device ? (phase(device, now()) === "test" ? 2 : 3) : pair ? 1 : 0;
  return (
    <section className="setup panel" id="setup" tabIndex={-1}>
      <ol className="steps">
        {labels.map((label, i) => (
          <li key={label} aria-current={i === step ? "step" : undefined} className={i < step ? "done" : ""}>
            <span>{i < step ? <Icon name="check" /> : i + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      <div className="sheet">
        {device ? (
          <Run device={device} refresh={refresh} />
        ) : pair ? (
          <>
            <Pair accountId={accountId} paired={paired} />
            <button type="button" className="back" onClick={() => change(false)}>
              ← {t("К установке", "Back to setup", "返回安装步骤")}
            </button>
          </>
        ) : (
          <Prepare windows={windows} choose={choose} next={() => change(true)} />
        )}
      </div>
    </section>
  );
}
