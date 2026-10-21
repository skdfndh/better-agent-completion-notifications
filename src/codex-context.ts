import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { defaultRuntimeDirectory } from "./event-log.ts";
import type { TaskEvent } from "./types.ts";

interface CodexContextOptions {
  appDataPath?: string;
  sessionIndexPath?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function promptPath(sessionId: string, appDataPath?: string): string | undefined {
  if (!/^[a-zA-Z0-9_-]+$/.test(sessionId)) return undefined;
  return join(defaultRuntimeDirectory(appDataPath), "prompts", `${sessionId}.json`);
}

function excerpt(value: string, limit: number): string {
  const characters = Array.from(value.replace(/\s+/g, " ").trim());
  return characters.length > limit ? `${characters.slice(0, limit).join("")}…` : characters.join("");
}

export async function rememberCodexPrompt(payload: unknown, options: CodexContextOptions = {}): Promise<void> {
  if (!isRecord(payload) || payload.hook_event_name !== "UserPromptSubmit") return;
  const sessionId = text(payload.session_id);
  const turnId = text(payload.turn_id);
  const prompt = text(payload.prompt);
  if (!sessionId || !turnId || !prompt) return;
  const path = promptPath(sessionId, options.appDataPath);
  if (!path) return;

  const existing = await readSavedPrompt(path);
  if (existing?.turnId === turnId) return;
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify({ turnId, prompt: excerpt(prompt, 100) }), { encoding: "utf8", mode: 0o600 });
}

async function readSavedPrompt(path: string): Promise<Record<string, unknown> | undefined> {
  try {
    const saved: unknown = JSON.parse(await readFile(path, "utf8"));
    return isRecord(saved) ? saved : undefined;
  } catch {
    return undefined;
  }
}

async function readThreadName(sessionId: string, indexPath: string): Promise<string | undefined> {
  try {
    const lines = (await readFile(indexPath, "utf8")).split(/\r?\n/);
    let name: string | undefined;
    for (const line of lines) {
      if (!line.includes(sessionId)) continue;
      try {
        const entry: unknown = JSON.parse(line);
        if (isRecord(entry) && entry.id === sessionId) name = text(entry.thread_name);
      } catch { }
    }
    return name ? excerpt(name, 80) : undefined;
  } catch {
    return undefined;
  }
}

async function readPrompt(sessionId: string, turnId: string, appDataPath?: string): Promise<string | undefined> {
  const path = promptPath(sessionId, appDataPath);
  if (!path) return undefined;
  const saved = await readSavedPrompt(path);
  return saved?.turnId === turnId ? text(saved.prompt) : undefined;
}

export async function forgetCodexPrompt(payload: unknown, options: CodexContextOptions = {}): Promise<void> {
  if (!isRecord(payload)) return;
  const sessionId = text(payload.session_id);
  const turnId = text(payload.turn_id);
  if (!sessionId || !turnId) return;
  const path = promptPath(sessionId, options.appDataPath);
  if (!path) return;
  const saved = await readSavedPrompt(path);
  if (saved?.turnId === turnId) {
    try {
      await rm(path, { force: true });
    } catch { }
  }
}

export async function withCodexContext(event: TaskEvent, payload: unknown, options: CodexContextOptions = {}): Promise<TaskEvent> {
  if (event.source !== "codex" || event.status !== "completed" || !isRecord(payload)) return event;
  const turnId = text(payload.turn_id);
  if (!turnId) return event;
  const indexPath = options.sessionIndexPath ?? join(process.env.CODEX_HOME ?? join(homedir(), ".codex"), "session_index.jsonl");
  const [name, prompt] = await Promise.all([
    readThreadName(event.taskId, indexPath),
    readPrompt(event.taskId, turnId, options.appDataPath),
  ]);
  return {
    ...event,
    title: name ? `Codex · ${name}` : event.title,
    summary: prompt ? `本轮提问：${prompt}` : event.summary,
  };
}
