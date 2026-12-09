import { spawn } from "node:child_process";

const nodeMajor = Number(process.versions.node.split(".")[0]);
const needsSystemCaFlag =
  process.platform === "win32" &&
  nodeMajor >= 24 &&
  !process.execArgv.includes("--use-system-ca");

if (needsSystemCaFlag) {
  const child = spawn(process.execPath, ["--use-system-ca", "server/index.js"], {
    stdio: "inherit",
    env: process.env,
  });
  child.on("exit", (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
    } else {
      process.exit(code ?? 0);
    }
  });
} else {
  await import("../server/index.js");
}
