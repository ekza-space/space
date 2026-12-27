import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// PCM16 mono at 16 kHz, up to 90 s. No file names, containers, codecs or
// subprocess options supplied by the browser. The process exits after one clip.
const maxBytes = 90 * 16000 * 2;
const script = `
import sys
import numpy as np
from faster_whisper import WhisperModel

pcm=np.frombuffer(sys.stdin.buffer.read(),dtype='<i2').astype(np.float32)/32768
model=WhisperModel(sys.argv[1],device='cpu',compute_type='int8',cpu_threads=4,local_files_only=True)
segments,_=model.transcribe(pcm,beam_size=2,vad_filter=True,condition_on_previous_text=False,
    vad_parameters=dict(min_silence_duration_ms=550),temperature=0.0)
text=" ".join(s.text.strip() for s in segments if s.no_speech_prob<0.7)
sys.stdout.buffer.write(text.strip().encode('utf-8'))
`;

export function decodeVoice(body) {
  if (typeof body !== "string" || body.length > (maxBytes * 4) / 3 + 64) return;
  try {
    const { pcm } = JSON.parse(body);
    if (typeof pcm !== "string" || pcm.length > (maxBytes * 4) / 3) return;
    const raw = Buffer.from(pcm, "base64");
    if (raw.length < 16000 || raw.length % 2 || raw.length > maxBytes || raw.toString("base64") !== pcm)
      return;
    return raw;
  } catch {
    return;
  }
}

export function localWhisper(dir = join(homedir(), ".local", "share", "ekza-kepos")) {
  const python = join(dir, "whisper-env", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
  const model = join(dir, "whisper-model");
  if (
    ![python, ...["model.bin", "tokenizer.json", "config.json"].map((f) => join(model, f))].every(existsSync)
  )
    return;
  let busy = false;
  return async (body, signal) => {
    if (busy) return { status: 429 };
    const audio = decodeVoice(body);
    if (!audio) return { status: 400 };
    signal.throwIfAborted();
    busy = true;
    try {
      const text = await new Promise((resolve, reject) => {
        const task = spawn(python, ["-I", "-B", "-c", script, model], {
          stdio: ["pipe", "pipe", "ignore"],
          signal,
          timeout: 180000,
          killSignal: "SIGKILL",
          env: {
            PATH: process.env.PATH,
            HOME: homedir(),
            SystemRoot: process.env.SystemRoot,
            HF_HUB_OFFLINE: "1",
            HF_HUB_DISABLE_TELEMETRY: "1",
            OMP_NUM_THREADS: "4",
            OPENBLAS_NUM_THREADS: "1",
          },
        });
        let output = "";
        task.on("error", reject);
        task.stdin.on("error", () => {});
        task.stdout.setEncoding("utf8").on("data", (s) => {
          output += s;
          if (output.length > 8000) task.kill("SIGKILL");
        });
        task.on("close", (code) =>
          code === 0 ? resolve(output.trim()) : reject(Error("Whisper unavailable")),
        );
        task.stdin.end(audio);
      });
      return text ? { status: 200, text } : { status: 422 };
    } finally {
      busy = false;
    }
  };
}
