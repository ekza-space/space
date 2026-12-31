import { createInterface } from "node:readline/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { existsSync, mkdirSync, readFileSync, writeFileSync, lstatSync, renameSync } from "node:fs";
import { online } from "./host.mjs";
import { pair } from "./pair.mjs";
import { privateGpu } from "../local.mjs";
import { MODEL } from "../../teachers/model.mjs";
import { ekzaServer } from "kepos-runtime";

async function main() {
  process.umask(0o077);
  const [major, minor] = process.versions.node.split(".").map(Number);
  if (major < 22 || (major === 22 && minor < 13)) throw Error("Нужен Node.js 22.13+");
  const [label = "My GPU", port = "11434", flag] = process.argv.slice(2);
  if (!/^[\p{L}\p{N} ._()@+-]{1,48}$/u.test(label) || !label.trim() || (flag && flag !== "--new"))
    throw Error('node kepos-gpu.mjs "My GPU" 11434 [--new]');
  const gpu = privateGpu({ port: Number(port) });
  try {
    await gpu.check();
  } catch {
    throw Error("Проверьте Ollama на 127.0.0.1:" + port + " и локальную сборку " + MODEL);
  }
  const dir = join(homedir(), ".config", "ekza-kepos");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const guard = (path) => {
    const st = lstatSync(path);
    if (
      st.isSymbolicLink() ||
      (process.platform !== "win32" && (st.uid !== process.getuid() || st.mode & 0o077))
    )
      throw Error("Требуется личный доступ к " + path);
  };
  guard(dir);
  const file = join(dir, "personal.json");
  if (!existsSync(file) || flag === "--new") {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    try {
      if (
        flag === "--new" &&
        existsSync(file) &&
        (await rl.question("Начать с новой библиотекой? Старые ключи останутся в архиве. Введите NEW: ")) !==
          "NEW"
      )
        return;
      await pair({
        label,
        url: "wss://hub.ekza.io/api/studio/ekza/socket",
        display(code) {
          console.log("Откройте https://kepos.ekza.io/ → Подключить GPU. Код на 5 минут:", code);
        },
        async approve(username, mode) {
          const access = {
            private: "только владелец",
            friends: "друзья по приглашению",
            community: "все вошедшие в Kepos",
          }[mode];
          const user = String(username).replace(/[^\p{L}\p{N}_.-]/gu, "?");
          console.log(
            "Владелец @" +
              user +
              " · " +
              access +
              "\nВладелец управляет доступом и локальной библиотекой. Подтверждайте только свой аккаунт.",
          );
          return access && (await rl.question("Для подключения введите YES: ")) === "YES";
        },
        save(record) {
          if (flag === "--new" && existsSync(file)) renameSync(file, file + "." + Date.now());
          writeFileSync(file, JSON.stringify(record), { flag: "wx", mode: 0o600 });
        },
      });
    } finally {
      rl.close();
    }
  }
  guard(file);
  const { id } = JSON.parse(readFileSync(file, "utf8"));
  if (!/^[a-f0-9]{32}$/.test(id)) throw Error("Некорректная регистрация");
  console.log("Подключение к Kepos. Для остановки нажмите Ctrl+C.");
  await online(null, port, file, ekzaServer, "history-" + id);
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
