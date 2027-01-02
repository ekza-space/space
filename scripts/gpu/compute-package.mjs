import { strToU8, zipSync } from "fflate";

// Downloads is an untrusted working directory. Resolve Node in Program Files
// and switch there before launching. Never look for node.exe next to the file.
const windows = [
  "@echo off",
  "setlocal EnableExtensions DisableDelayedExpansion",
  'set "client=%~dp0ekza-compute.mjs"',
  'if not exist "%client%" goto missing',
  'if not "%ProgramFiles:~1,2%"==":\\" goto missing',
  'if not exist "%ProgramFiles%\\nodejs\\node.exe" goto missing',
  'cd /d "%ProgramFiles%\\nodejs" || goto missing',
  '"%ProgramFiles%\\nodejs\\node.exe" "%client%" gui',
  "if not errorlevel 1 exit /b 0",
  ":missing",
  "echo Extract all files and use Node.js 22.13+ installed in Program Files. See README.txt.",
  "pause",
  "exit /b 1",
  "",
].join("\r\n");

const unix = [
  "#!/bin/sh",
  'case "$0" in */*) dir=${0%/*} ;; *) dir=. ;; esac',
  'dir=$(CDPATH= cd -P -- "$dir" && pwd) || exit 1',
  'PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"',
  'runtime=$(command -v node)',
  'case "$runtime" in /*) "$runtime" "$dir/ekza-compute.mjs" gui && exit 0 ;; esac',
  'echo "Extract all files and use Node.js 22.13+. See README.txt." >&2',
  'if [ -t 0 ]; then echo "Press Enter to close."; read -r answer; fi',
  "exit 1",
  "",
].join("\n");

const guide = `Ekza Compute · Orbit Kitten

Install Node.js 22.13+ from https://nodejs.org and start Ollama from https://ollama.com.
Extract the entire folder. Open Windows.cmd (Windows) or Mac.command (macOS).
On Linux open a terminal in this folder and run sh Linux.sh.
Open Model library to check local models. Orbit Kitten requires Gemma 4 26B Q4 (about 18 GB).
Keep the terminal open while sharing. Never share the local URL or pairing code.
Instructions and account access at https://space.ekza.io/compute?lang=en

Установите Node.js 22.13+ с https://nodejs.org и запустите Ollama с https://ollama.com.
Распакуйте всю папку. Откройте Windows.cmd в Windows или Mac.command в macOS.
На Linux откройте терминал в этой папке и выполните sh Linux.sh.
Проверьте «Библиотеку моделей». Для Orbit Kitten нужна Gemma 4 26B Q4 (около 18 ГБ).
Оставьте терминал открытым на время работы. Никому не передавайте адрес локальной панели и код привязки.
Инструкция и вход в аккаунт на https://space.ekza.io/compute?lang=ru
`;

export function computePackage(client) {
  // ZIP uses local dates. Fix the timestamp so identical builds have identical bytes.
  const executable = { attrs: 0o100755 << 16 };
  return zipSync(
    {
      "Ekza Compute/ekza-compute.mjs": client,
      "Ekza Compute/Windows.cmd": strToU8(windows),
      "Ekza Compute/Mac.command": [strToU8(unix), executable],
      "Ekza Compute/Linux.sh": [strToU8(unix), executable],
      "Ekza Compute/README.txt": strToU8(guide),
    },
    { os: 3, attrs: 0o100644 << 16, mtime: new Date(2000, 0, 1) }
  );
}
