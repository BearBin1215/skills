import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    cli: { type: "string" }, source: { type: "string" }, profile: { type: "string", default: "web" },
    check: { type: "boolean" }, "no-account-ui": { type: "boolean" }, help: { type: "boolean" },
    patch: { type: "string" },
  },
});
if (values.help || positionals.length !== 1) {
  console.log("node preview.mjs <bundle-dir|package.tgz> [--cli <dsh-path>] [--source <dsh-checkout>] [--no-account-ui] [--patch <test.yml>]");
  console.log("node preview.mjs <bundle-dir|package.tgz> [--cli <dsh-path>] --check [--profile <name>]");
  process.exit(values.help ? 0 : 2);
}
const { profile: target, check, source, patch } = values;
if (!/^[a-z][a-z0-9-]*$/.test(target) || target === "desktop" ||
    (check ? source || values["no-account-ui"] || patch : target !== "web")) {
  console.error("Use --check with a built-in CLI profile, or omit --check and --profile for Web preview.");
  process.exit(2);
}
const windows = process.platform === "win32";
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
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  /^(PATH|PATHEXT|HOME|USERPROFILE|APPDATA|LOCALAPPDATA|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|TMPDIR|LANG|LC_ALL|SHELL|DISPLAY|XDG_RUNTIME_DIR|WAYLAND_DISPLAY|P?NPM_CONFIG_OFFLINE)$/i.test(key)));
Object.assign(env, {
  DSH_HOME: join(dir, "home"), DSH_AGENTS_HOME: join(dir, "agents"), DSH_TELEMETRY_DISABLED: "1",
});

// Windows 版 Desktop 的 .cmd 启动器会再次解析命令行，每个参数都要保留引号。
function launch(args, web) {
  const options = {
    cwd: dir, env, windowsHide: true, detached: !windows,
    stdio: web ? ["ignore", "inherit", "inherit"] : ["ignore", "pipe", "pipe"],
  };
  if (!windows || !/\.(?:cmd|bat)$/i.test(cli)) return spawn(cli, args, options);
  const words = [cli, ...args].map(word => {
    if (/["%\r\n]/.test(word)) throw new Error("Unsupported character in Windows CLI argument");
    return "\"" + word + "\"";
  });
  return spawn(process.env.ComSpec || "cmd.exe", ["/d", "/v:off", "/s", "/c", "\"" + words.join(" ") + "\""],
    { ...options, windowsVerbatimArguments: true });
}

let keepDirectory = false;

function signalGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
  } catch (error) {
    if (error.code !== "ESRCH") throw error;
  }
}

async function run(label, args, { web = false, bundle } = {}) {
  const child = launch(args, web);
  // 启动器退出后，子进程仍可能占用输出管道。
  function cleanGroup() {
    if (windows || !child.pid) return;
    try {
      signalGroup(child.pid, "SIGKILL");
    } catch {
      keepDirectory = true;
      console.error("Could not clean up DSH process group " + child.pid + ".");
    }
  }
  child.once("exit", cleanGroup);
  let stopReason;
  let timer;
  function stop(reason) {
    if (stopReason || !child.pid || child.exitCode !== null || child.signalCode !== null) return;
    stopReason = reason;
    try {
      if (windows) {
        const result = spawnSync("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], {
          windowsHide: true, stdio: "ignore", timeout: 5000,
        });
        if (result.status !== 0) throw new Error("taskkill failed");
      } else {
        signalGroup(child.pid, "SIGINT");
        clearTimeout(timer);
        timer = setTimeout(cleanGroup, 5000);
      }
    } catch {
      keepDirectory = true;
      stopReason = undefined;
      console.error("Could not stop DSH PID " + child.pid + ". Verify its process tree before deleting the temporary directory.");
    }
  }

  const onSignal = () => stop("interrupted");
  let input;
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);
  const chunks = [];
  const diagnostics = [];
  if (web) {
    console.log("Keep the login URL private. Press Enter to stop or type restart to reuse this profile.");
    input = createInterface({ input: process.stdin, terminal: false });
    input.once("line", line => stop(line.trim() === "restart" ? "restart" : "stop"));
    input.once("close", () => stop("input closed"));
    if (process.stdin.readableEnded) stop("input closed");
  } else {
    let bytes = 0;
    timer = setTimeout(() => stop("timed out"), 120000);
    const capture = (chunk, output) => {
      bytes += chunk.length;
      if (bytes > 16 * 1024 * 1024) stop("output limit exceeded");
      else output?.push(chunk);
    };
    child.stdout.on("data", chunk => capture(chunk, chunks));
    child.stderr.on("data", chunk => capture(chunk, bundle ? diagnostics : null));
  }
  try {
    const [code, signal] = await once(child, "close");
    if (stopReason) {
      if (web) return stopReason;
      throw new Error(label + " " + stopReason);
    }
    // 缺失的目标行可能被跳过且 CLI 仍返回 0。只报告本包的警告，避免转发整段 stderr。
    for (const line of Buffer.concat(diagnostics).toString().split("\n")) {
      if (!line.includes("[" + bundle + "] patch:")) continue;
      const id = line.match(/patch: entry "([\w.@/-]+)" not found/)?.[1];
      console.warn("Patch warning:", id ? "missing target " + id : "inspect CLI diagnostics for " + bundle);
    }
    if (code !== 0) throw new Error(label + " failed (" + (signal ?? "exit " + code) + ")");
    return Buffer.concat(chunks).toString("utf8").trim();
  } finally {
    clearTimeout(timer);
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);
    input?.close();
  }
}

function readManifest(directory) {
  return JSON.parse(readFileSync(join(directory, "package.json"), "utf8"));
}

function readBundle(directory) {
  const pkg = readManifest(directory);
  if (!pkg.name || !pkg.dsh?.bundle?.patch) throw new Error("Expected package name and dsh.bundle.patch");
  return pkg;
}

// 由 DSH 安装原始输入。通过新增的直接依赖定位实际安装的包，无需解压或猜测文件名。
async function installBundle(plugin) {
  const profileDir = join(env.DSH_HOME, "profiles", target);
  await run("Initialize " + target + " profile", ["--profile", target, "--dump-default-config"]);
  const before = readManifest(profileDir).dependencies ?? {};
  await run("Install bundle", ["plugin", "--profile", target, "add", plugin]);
  const profile = readManifest(profileDir);
  const added = Object.keys(profile.dependencies ?? {}).filter(name => !Object.hasOwn(before, name));
  if (added.length !== 1) throw new Error("Expected one new profile dependency");
  const [name] = added;
  const pkg = readBundle(join(profileDir, "node_modules", name));
  if (pkg.name !== name || !profile.dsh.profile.bundles.includes(name)) {
    throw new Error("Bundle not registered: " + name);
  }
  console.log("Registered:", name, pkg.version ?? "", "· Source:", profile.dependencies[name]);
  return name;
}

try {
  const plugin = realpathSync(positionals[0]);
  const input = statSync(plugin);
  if (input.isDirectory()) readBundle(plugin);
  else if (!input.isFile() || !/\.tgz$/i.test(plugin)) {
    throw new Error("Expected a local bundle directory or .tgz file");
  }
  console.log("Temporary directory:", dir);
  console.log("DSH:", await run("Read DSH version", ["--version"]));
  console.log("Profile:", target, check ? "(no preview overlays)" : "(Web preview overlays)");
  const name = await installBundle(plugin);
  const patches = [];
  if (!check) {
    mkdirSync(join(dir, "Documents"));
    mkdirSync(join(dir, "workspace"));
    const overlay = [
      { id: "session-log-deepseek", config: { enabled: false } },
      { id: "session-telemetry-otel", disabled: true },
      { id: "ui-plugin-manager", config: { registryProbeEnabled: false } },
      { id: "workspace-controller", config: { documentsDirectory: join(dir, "Documents") } },
    ];
    if (values["no-account-ui"]) overlay.push({ id: "ui-settings-account", disabled: true });
    console.log("Preview overrides:", overlay.map(row => row.id).join(", "), source ? "+ picker" : "");
    writeFileSync(join(dir, "local.yml"), JSON.stringify(overlay));
    if (source) patches.push("--patch", realpathSync(join(source, "apps/web/tests/pin-browse-picker.overlay.yml")));
    patches.push("--patch", "./local.yml");
    if (patch) patches.push("--patch", realpathSync(patch));
  }
  const config = await run("Resolve " + target + " configuration", ["--profile", target, ...patches, "--dump-config"], { bundle: name });
  // 仅覆盖既有配置的插件会出现在 patched by 标记中。
  const found = config.split(/\r?\n/).some(line =>
    line.startsWith("# == ") && line.slice(5).split(/, (?:patched by )?/).includes(name));
  console.log("Config layer:", found ? "found" : "inspect manually");
  if (!check) {
    const args = ["web", ...patches, "--no-open", "--host", "127.0.0.1", "--port", "0"];
    while (await run("Web preview", args, { web: true }) === "restart" && !keepDirectory && !process.stdin.readableEnded) {
      console.log("Restarting Web with the same temporary profile.");
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (keepDirectory) {
    console.error("Temporary directory retained: " + dir);
    process.exitCode = 1;
  } else {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
