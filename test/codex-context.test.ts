import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { forgetCodexPrompt, rememberCodexPrompt, withCodexContext } from "../src/codex-context.ts";
import { mapCodexHookEvent } from "../src/codex-hooks.ts";
import { DEFAULT_PREFERENCES } from "../src/preferences.ts";

async function runHook(payload: object, directory: string): Promise<void> {
  const child = spawn(process.execPath, ["--experimental-strip-types", join(process.cwd(), "src", "hook-handler.ts"), "--source", "codex"], {
    env: { ...process.env, APPDATA: directory, CODEX_HOME: directory },
    stdio: ["pipe", "ignore", "pipe"],
  });
  let errorOutput = "";
  child.stderr.setEncoding("utf8").on("data", (chunk) => { errorOutput += chunk; });
  child.stdin.end(JSON.stringify(payload));
  const exitCode = await new Promise<number>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) => resolve(code ?? -1));
  });
  assert.equal(exitCode, 0, errorOutput);
}

test("Codex 完成提醒显示最新对话名称和本轮提问", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "codex-reminder-context-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const indexPath = join(directory, "session_index.jsonl");
  await writeFile(indexPath, [
    JSON.stringify({ id: "session-1", thread_name: "旧名称" }),
    JSON.stringify({ id: "session-2", thread_name: "其他对话" }),
    JSON.stringify({ id: "session-1", thread_name: "编译技术" }),
  ].join("\n"), "utf8");
  await rememberCodexPrompt({ hook_event_name: "UserPromptSubmit", session_id: "session-1", turn_id: "turn-1", prompt: "请检查编译配置\n并给出建议" }, { appDataPath: directory });
  await rememberCodexPrompt({ hook_event_name: "UserPromptSubmit", session_id: "session-1", turn_id: "turn-1", prompt: "后续补充说明" }, { appDataPath: directory });

  const payload = { hook_event_name: "Stop", session_id: "session-1", turn_id: "turn-1" };
  const event = mapCodexHookEvent(payload);
  assert.ok(event);
  const enriched = await withCodexContext(event, payload, { appDataPath: directory, sessionIndexPath: indexPath });
  assert.equal(enriched.title, "Codex · 编译技术");
  assert.equal(enriched.summary, "本轮提问：请检查编译配置 并给出建议");
  await forgetCodexPrompt(payload, { appDataPath: directory });
  await assert.rejects(readFile(join(directory, "CodexTaskReminder", "prompts", "session-1.json"), "utf8"), { code: "ENOENT" });
});

test("缺少名称或提问时保留原提醒，不使用上一轮提问", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "codex-reminder-context-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await rememberCodexPrompt({ hook_event_name: "UserPromptSubmit", session_id: "session-1", turn_id: "turn-old", prompt: "旧提问" }, { appDataPath: directory });
  const payload = { hook_event_name: "Stop", session_id: "session-1", turn_id: "turn-new" };
  const event = mapCodexHookEvent(payload);
  assert.ok(event);
  const enriched = await withCodexContext(event, payload, { appDataPath: directory, sessionIndexPath: join(directory, "missing.jsonl") });
  assert.equal(enriched.title, event.title);
  assert.equal(enriched.summary, event.summary);
});

test("钩子进程将本轮提问写入完成事件且不启动弹窗", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "codex-reminder-hook-context-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const runtimeDirectory = join(directory, "CodexTaskReminder");
  await mkdir(runtimeDirectory, { recursive: true });
  await writeFile(join(directory, "session_index.jsonl"), `${JSON.stringify({ id: "session-1", thread_name: "编译技术" })}\n`, "utf8");
  await writeFile(join(runtimeDirectory, "preferences.json"), JSON.stringify({
    ...DEFAULT_PREFERENCES,
    enabledSources: { ...DEFAULT_PREFERENCES.enabledSources, codex: false },
  }), "utf8");

  await runHook({ hook_event_name: "UserPromptSubmit", session_id: "session-1", turn_id: "turn-1", prompt: "请检查本轮编译问题" }, directory);
  await runHook({ hook_event_name: "Stop", session_id: "session-1", turn_id: "turn-1" }, directory);
  const event = JSON.parse((await readFile(join(runtimeDirectory, "events.ndjson"), "utf8")).trim());
  assert.equal(event.title, "Codex · 编译技术");
  assert.equal(event.summary, "本轮提问：请检查本轮编译问题");
  await assert.rejects(readFile(join(runtimeDirectory, "prompts", "session-1.json"), "utf8"), { code: "ENOENT" });
});

test("没有会话记录的临时 Codex 会话不写入提醒事件", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "codex-reminder-ephemeral-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const runtimeDirectory = join(directory, "CodexTaskReminder");
  await mkdir(runtimeDirectory, { recursive: true });
  await writeFile(join(runtimeDirectory, "preferences.json"), JSON.stringify({
    ...DEFAULT_PREFERENCES,
    enabledSources: { ...DEFAULT_PREFERENCES.enabledSources, codex: false },
  }), "utf8");

  const payload = { session_id: "ephemeral-1", turn_id: "turn-1", transcript_path: null };
  await runHook({ ...payload, hook_event_name: "UserPromptSubmit", prompt: "临时提问" }, directory);
  await runHook({ ...payload, hook_event_name: "Interrupt" }, directory);
  await runHook({ ...payload, hook_event_name: "Stop" }, directory);

  await assert.rejects(readFile(join(runtimeDirectory, "events.ndjson"), "utf8"), { code: "ENOENT" });
  await assert.rejects(readFile(join(runtimeDirectory, "prompts", "ephemeral-1.json"), "utf8"), { code: "ENOENT" });
});

test("有会话记录的 Codex 中断仍写入提醒事件", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "codex-reminder-interrupt-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const runtimeDirectory = join(directory, "CodexTaskReminder");
  await mkdir(runtimeDirectory, { recursive: true });
  await writeFile(join(runtimeDirectory, "preferences.json"), JSON.stringify({
    ...DEFAULT_PREFERENCES,
    enabledSources: { ...DEFAULT_PREFERENCES.enabledSources, codex: false },
  }), "utf8");
  const transcriptPath = join(directory, "persistent-1.jsonl");
  await writeFile(transcriptPath, "", "utf8");

  await runHook({
    hook_event_name: "Interrupt",
    session_id: "persistent-1",
    turn_id: "turn-1",
    transcript_path: transcriptPath,
  }, directory);

  const event = JSON.parse((await readFile(join(runtimeDirectory, "events.ndjson"), "utf8")).trim());
  assert.equal(event.status, "interrupted");
  assert.equal(event.sessionId, "persistent-1");
});
