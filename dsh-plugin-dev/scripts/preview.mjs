/**
 * 在临时 Web profile 中预览可信的本地 DSH 插件。需要 Node.js 24 或更高版本。
 * 若 DSH 随附符合版本要求的独立 Node.js，可直接使用。
 * 在应用资源目录的 runtime/primary-runtime/dependencies/node/bin/ 中查找 node
 * （Windows 为 node.exe），并通过 --version 核对版本。
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { parseArgs } from "node:util";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { cli: { type: "string" }, source: { type: "string" }, check: { type: "boolean" }, help: { type: "boolean" } },
});
if (values.help || positionals.length !== 1) {
  console.log("node preview.mjs <bundle-dir> [--cli <dsh-path>] [--source <dsh-checkout>] [--check]");
  process.exit(values.help ? 0 : 2);
}
const plugin = realpathSync(positionals[0]);
const pkg = JSON.parse(readFileSync(join(plugin, "package.json"), "utf8"));
if (!pkg.name || !pkg.dsh?.bundle?.patch) throw new Error("Expected package name and dsh.bundle.patch");
const picker = values.source && realpathSync(join(values.source, "apps/web/tests/pin-browse-picker.overlay.yml"));
const windows = process.platform === "win32";
// Windows 启动器需要根据自身所在目录查找配套运行时。
function locateCli() {
  if (values.cli) return resolve(values.cli);
  if (!windows) return "dsh";
  for (const folder of (process.env.PATH || "").split(delimiter).filter(Boolean)) {
    for (const name of ["dsh.exe", "dsh.cmd", "dsh.bat"]) {
      const candidate = resolve(folder.replace(/^"|"$/g, ""), name);
      if (existsSync(candidate)) return candidate;
    }
  }
  throw new Error("dsh not found on PATH. Use --cli with the path to dsh.cmd or dsh.exe.");
}
const cli = locateCli();
const dir = mkdtempSync(join(tmpdir(), "dsh-preview-"));
const home = join(dir, "home");
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  /^(PATH|PATHEXT|HOME|USERPROFILE|APPDATA|LOCALAPPDATA|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|TMPDIR|LANG|LC_ALL|SHELL|DISPLAY|XDG_RUNTIME_DIR|WAYLAND_DISPLAY|P?NPM_CONFIG_OFFLINE)$/i.test(key)));
Object.assign(env, {
  DSH_HOME: home, DSH_AGENTS_HOME: join(dir, "agents"), DSH_TELEMETRY_DISABLED: "1",
});

// Windows 版 Desktop 的 .cmd 启动器会再次解析命令行，每个参数都要保留引号。
function command(...args) {
  const options = { cwd: dir, env, windowsHide: true };
  if (!windows || /\.exe$/i.test(cli)) return [cli, args, options];
  const words = [cli, ...args].map(word => {
    if (/["%\r\n]/.test(word)) throw new Error("Unsupported character in Windows CLI argument");
    return "\"" + word + "\"";
  });
  return [process.env.ComSpec || "cmd.exe", ["/d", "/v:off", "/s", "/c", "\"" + words.join(" ") + "\""],
    { ...options, windowsVerbatimArguments: true }];
}

function run(...args) {
  const [file, argv, opts] = command(...args);
  const result = spawnSync(file, argv, { ...opts, encoding: "utf8", timeout: 60000, maxBuffer: 16 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error((result.stderr || result.stdout || "dsh failed").trim());
  if (result.stderr.trim()) console.error(result.stderr.trim());
  return result.stdout.trim();
}

async function preview(patches) {
  const [file, args, opts] = command("web", ...patches, "--no-open", "--host", "127.0.0.1", "--port", "0");
  const web = spawn(file, args, { ...opts, stdio: ["ignore", "inherit", "inherit"] });
  let stopping = false;
  function stop() {
    if (stopping || !web.pid || web.exitCode !== null) return;
    stopping = true;
    // 只结束本次启动的 CLI 及其子进程，避免影响日常使用的 DSH。
    if (windows) {
      const result = spawnSync("taskkill.exe", ["/PID", String(web.pid), "/T", "/F"], { windowsHide: true });
      if (result.status !== 0) {
        stopping = false;
        console.error("Could not stop Web PID " + web.pid + ". Press Enter to retry.");
      }
    } else web.kill("SIGINT");
  }
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  process.stdin.on("data", stop);
  console.log("Keep the login URL private. Press Enter here to stop.");
  try {
    const code = await new Promise((done, reject) => web.on("error", reject).on("close", done));
    if (code !== 0 && !stopping) throw new Error("Web exited with code " + code);
  } finally {
    process.stdin.off("data", stop);
    process.stdin.pause();
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
}

try {
  console.log("Temporary directory:", dir);
  console.log("DSH:", run("--version"));
  mkdirSync(join(dir, "Documents"));
  mkdirSync(join(dir, "workspace"));
  const overlay = [
    { id: "session-log-deepseek", config: { enabled: false } },
    { id: "session-telemetry-otel", disabled: true },
    { id: "ui-plugin-manager", config: { registryProbeEnabled: false } },
    { id: "workspace-controller", config: { documentsDirectory: join(dir, "Documents") } },
  ];
  writeFileSync(join(dir, "local.yml"), JSON.stringify(overlay));
  const patches = [...(picker ? ["--patch", picker] : []), "--patch", "./local.yml"];
  run("web", "--dump-default-config");
  run("plugin", "--profile", "web", "add", plugin);
  const config = run("web", ...patches, "--dump-config");
  const profile = JSON.parse(readFileSync(join(home, "profiles/web/package.json"), "utf8"));
  if (!profile.dsh.profile.bundles.includes(pkg.name)) throw new Error("Missing bundle: " + pkg.name);
  console.log("Registered:", pkg.name, "· Config layer:", config.includes("# == " + pkg.name) ? "found" : "inspect manually");
  if (!values.check) await preview(patches);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  // 直接删除临时目录中的链接，不能解析链接后再删除，否则会误删插件源码。
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  if (!existsSync(join(plugin, "package.json"))) throw new Error("Source package is missing");
}
