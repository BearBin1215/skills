import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { approvalProbe } from "./sdk-approvals.mjs";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    "sdk-root": { type: "string", default: process.cwd() },
    "allow-once": { type: "boolean" }, help: { type: "boolean" },
  },
});
if (values.help || positionals.length !== 2) {
  console.log("node sdk-check.mjs <bundle-dir|package.tgz> <steps.json> [--sdk-root <project-dir>] [--allow-once]");
  console.log("--allow-once  Permit explicitly planned allowed-once decisions for trusted local tests.");
  process.exit(values.help ? 0 : 2);
}
const [input, plan] = positionals;
const bundle = realpathSync(input);
const steps = JSON.parse(readFileSync(plan, "utf8"));
assert(Array.isArray(steps) && steps.length, "Expected a non-empty array of steps");
for (const { name, args, includes, equals, error } of steps) {
  assert(typeof name === "string" && name && args && typeof args === "object" && !Array.isArray(args), "Expected name and args");
  assert((typeof includes === "string" && includes.length && equals === undefined) ||
    (typeof equals === "string" && includes === undefined), "Specify either includes (non-empty) or equals");
  assert(error === undefined || typeof error === "boolean", "Expected boolean error flag");
}

// CLI 和适配器均从 SDK 安装中解析，避免 PATH 指向其他版本或 .cmd 启动器。
const project = createRequire(resolve(values["sdk-root"], "package.json"));
const sdk = project.resolve("@deepseek-ai/dsh-sdk-client");
const fromSdk = createRequire(sdk);
const manifest = fromSdk.resolve("@deepseek-ai/dsh/package.json");
const cli = join(dirname(manifest), fromSdk(manifest).bin.dsh);
const llm = pathToFileURL(fromSdk.resolve("@deepseek-ai/dsh-llm")).href;
const { DeepSeekHarness } = await import(pathToFileURL(sdk));
const root = mkdtempSync(join(tmpdir(), "dsh-sdk-"));
const cwd = join(root, "workspace");
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  /^(PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|LANG|LC_ALL|SHELL|P?NPM_CONFIG_OFFLINE)$/i.test(key)));
Object.assign(env, {
  HOME: root, USERPROFILE: root, APPDATA: join(root, "appdata"), LOCALAPPDATA: join(root, "local"),
  TMPDIR: root, TEMP: root, TMP: root, DSH_HOME: join(root, "home"), DSH_AGENTS_HOME: join(root, "agents"),
  DSH_TELEMETRY_DISABLED: "1", DSH_PRIMARY_RUNTIME: "",
});
let stage = "CLI version";
function dsh(...args) {
  return execFileSync(process.execPath, [cli, ...args], {
    env, cwd: root, encoding: "utf8", windowsHide: true, timeout: 60000, stdio: "pipe",
  });
}

async function check() {
  mkdirSync(cwd);
  const version = dsh("--version").trim();
  console.log("DSH:", version, "· Profile: sdk");
  assert.equal(version, project("@deepseek-ai/dsh-sdk-client/package.json").version, "SDK version mismatch");
  stage = "sdk profile installation";
  dsh("plugin", "--profile", "sdk", "add", bundle);
  const patch = join(root, "fixture.yml");
  const trace = join(root, "declarations.txt");
  const config = { llm, trace, steps };
  const name = fileURLToPath(new URL("./sdk-fixture.mjs", import.meta.url));
  writeFileSync(patch, JSON.stringify([{ insert: [{ id: "local-fixture", name, config }] }]));
  stage = "SDK initialization";
  const harness = new DeepSeekHarness({
    profile: "sdk", dshHome: env.DSH_HOME, processCwd: root, cwd, env, patches: [patch],
    provider: "local-fixture", model: "scripted", initializeTimeoutMs: 30000, approvalRequests: true,
  });
  try {
    const session = harness.session();
    const probe = approvalProbe(session.id, steps, { allowOnce: values["allow-once"] });
    harness.client.start();
    harness.client.onRequest(probe.onRequest);
    await harness.start();
    stage = "fixture run";
    const result = await Promise.race([
      session.run("Run the local tool checks.", { onNotification: probe.onNotification }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Timed out")), 60000).unref()),
    ]);
    const declarations = readFileSync(trace, "utf8").trim().split(/\r?\n/);
    const calls = result.events.filter(e => e.type === "tool/call");
    const replies = result.events.filter(e => e.type === "tool/result");
    for (const [i, step] of steps.entries()) {
      const label = "Step " + (i + 1) + " (" + step.name + ")";
      assert(declarations[i] !== "shorthand", label + " model received parameter shorthand. Use defineTool or pass JSON Schema with properties to ctx.tools.register");
      assert(declarations[i] === "visible", label + " missing from model request");
      const call = calls[i]?.data;
      assert(call?.name === step.name, label + " missing or out of order");
      assert.deepEqual(JSON.parse(call.arguments), step.args, label + " arguments changed");
      assert.equal(call.callId, "fixture-" + (i + 1), label + " unexpected call ID");
      const { message: reply, error } = replies[i]?.data ?? {};
      assert(reply?.toolCallId === call.callId, label + " missing or out-of-order tool result");
      const code = error?.code;
      probe.checkResult(call.callId, code);
      assert(Boolean(reply.isError) === (step.error ?? false), label + " unexpected result status" + (code ? " (" + code + ")" : ""));
      const texts = reply.content.filter(c => c.type === "text").map(c => c.text);
      if (step.equals !== undefined) assert.deepEqual(texts, [step.equals], label + " text mismatch");
      else assert(texts.some(text => text.includes(step.includes)), label + " expected text missing");
      console.log(label, step.error ? "expected error" : "ok", ...(step.approval ? [step.approval] : []));
    }
    probe.verify(result.events);
    assert.equal(calls.length, steps.length);
    assert.equal(replies.length, steps.length);
    assert.equal(result.finishReason, "completed");
    assert.equal(result.finalResponse, "done");
  } finally {
    await harness.close();
  }
}
try {
  await check();
} catch (error) {
  console.error(error.code === "ERR_ASSERTION" ? error.message : "Failed during " + stage + ". Inspect CLI or SDK diagnostics locally.");
  process.exitCode = 1;
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 5 });
}
