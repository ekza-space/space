import assert from "node:assert/strict";
import test from "node:test";
import { nvidiaLoad } from "../characters/nvidia-load.mjs";

const windows = (overrides = {}) => ({
  platform: "win32",
  env: {
    SystemRoot: "D:\\Windows",
    ProgramFiles: "D:\\Program Files",
    PATH: ".;C:\\Users\\Me\\Downloads",
    EKZA_NODE_KEY: "sample",
    ...overrides,
  },
});
const missing = () => Object.assign(new Error("Missing driver"), { code: "ENOENT" });

test("Windows samples only the requested NVIDIA index from System32 with a restricted environment", async (t) => {
  const run = t.mock.fn(async () => ({ stdout: " 0\r\n" }));
  assert.equal(await nvidiaLoad(4, run, windows()), 0);
  assert.equal(run.mock.callCount(), 1);
  const [file, args, options] = run.mock.calls[0].arguments;
  assert.equal(file, "D:\\Windows\\System32\\nvidia-smi.exe");
  assert.deepEqual(args, ["--id=4", "--query-gpu=utilization.gpu", "--format=csv,noheader,nounits"]);
  assert.equal(options.cwd, "D:\\Windows\\System32");
  assert.equal(options.windowsHide, true);
  assert.ok(!options.shell);
  assert.ok(options.timeout > 0 && options.timeout <= 1000);
  assert.deepEqual(options.env, { PATH: "D:\\Windows\\System32", SystemRoot: "D:\\Windows" });
});

test("Windows can use a legacy NVSMI installation without invoking a shell", async (t) => {
  const run = t.mock.fn(async (file) => {
    if (file.includes("System32")) throw missing();
    return { stdout: "96\r\n" };
  });
  assert.equal(await nvidiaLoad(0, run, windows()), 96);
  assert.equal(run.mock.callCount(), 2);
  const [file, , options] = run.mock.calls[1].arguments;
  assert.equal(file, "D:\\Program Files\\NVIDIA Corporation\\NVSMI\\nvidia-smi.exe");
  assert.equal(options.cwd, "D:\\Program Files\\NVIDIA Corporation\\NVSMI");
  assert.ok(!options.shell);
  assert.deepEqual(options.env, { PATH: "D:\\Windows\\System32", SystemRoot: "D:\\Windows" });
});

test("Windows skips missing, relative, remote or custom driver paths and invalid indices", async (t) => {
  const run = t.mock.fn(async () => {
    throw missing();
  });
  for (const SystemRoot of [undefined, ".", "\\\\host\\Windows", "D:\\Downloads\\Windows", "C:Windows"]) {
    assert.equal(await nvidiaLoad(0, run, windows({ SystemRoot })), undefined);
  }
  for (const index of [-1, "0", 16, 1.5]) assert.equal(await nvidiaLoad(index, run, windows()), undefined);
  assert.equal(run.mock.callCount(), 0);
  assert.equal(await nvidiaLoad(0, run, windows({ ProgramFiles: "." })), undefined);
  assert.equal(run.mock.callCount(), 1);
  assert.equal(await nvidiaLoad(0, run, windows()), undefined);
  assert.equal(run.mock.callCount(), 3);
});

test("Windows ignores invalid samples and does not retry timed out or denied commands", async (t) => {
  for (const reading of ["N/A\r\n", "45\r\n0\r\n", "101", { code: "ETIMEDOUT" }, { code: "EACCES" }]) {
    const run = t.mock.fn(async () => {
      if (reading.code) throw reading;
      return { stdout: reading };
    });
    assert.equal(await nvidiaLoad(3, run, windows()), undefined);
    assert.equal(run.mock.callCount(), 1);
  }
});
