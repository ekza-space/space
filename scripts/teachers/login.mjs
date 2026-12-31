import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { authorize } from "./authorize.mjs";

const code = async () =>
  (await readFile(join(homedir(), ".config/ekza-teachers/runtime/agora.code"), "utf8")).trim();
try {
  const remote = process.argv.includes("--ssh") || Boolean(process.env.SSH_CONNECTION || process.env.SSH_TTY);
  if (remote && !process.stdout.isTTY) {
    console.error("Для входа нужен интерактивный терминал. Подключитесь по SSH с параметром -t.");
    process.exit(1);
  }
  await code();
  await authorize(
    "https://wss.ekza.io",
    async (url) => {
      if (url.origin !== "https://hub.ekza.io") throw Error("Unexpected Hub");
      if (remote) {
        console.log(
          "Откройте ссылку в своём браузере и подтвердите вход в Ekza Space. Ссылку нельзя передавать другим. Оставьте SSH открытым до подтверждения.",
        );
        console.log(url.href);
      } else await promisify(execFile)("xdg-open", [url.href], { timeout: 15000 });
      console.log(
        "Подтверди свой аккаунт в Ekza Hub в браузере. Вклад компьютера будет учитываться в течение 90 дней.",
      );
    },
    code,
  );
  console.log("Компьютер привязан к подтверждённому профилю.");
} catch {
  console.error("Вход не завершён. Проверь ekza-education status и повтори вход или введи код в серверной.");
  process.exitCode = 1;
}
