import { mapAgentHookEvent } from "./agent-adapters.ts";
import { forgetCodexPrompt, rememberCodexPrompt, withCodexContext } from "./codex-context.ts";
import { dispatchTaskEvent } from "./event-dispatcher.ts";
import { AGENT_SOURCES, type AgentSource } from "./types.ts";

async function readStandardInput(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  return Buffer.concat(chunks).toString("utf8");
}

function resolveSource(argumentsAfterScript: string[]): AgentSource {
  const sourceIndex = argumentsAfterScript.indexOf("--source");
  const source = sourceIndex === -1 ? "codex" : argumentsAfterScript[sourceIndex + 1];
  if (!(AGENT_SOURCES as readonly string[]).includes(source)) {
    throw new Error("无效的任务提醒来源。");
  }
  return source as AgentSource;
}

function isEphemeralCodexHook(source: AgentSource, payload: unknown): boolean {
  // 未保存会话记录的临时运行不应成为用户对话的完成或中断提醒。
  return source === "codex"
    && typeof payload === "object"
    && payload !== null
    && "transcript_path" in payload
    && payload.transcript_path === null;
}

try {
  const rawInput = await readStandardInput();
  const payload = JSON.parse(rawInput) as unknown;
  const source = resolveSource(process.argv.slice(2));
  if (!isEphemeralCodexHook(source, payload)) {
    if (source === "codex") {
      try {
        await rememberCodexPrompt(payload);
      } catch {
        // 提问摘录不可用时仍让原有提醒链路继续工作。
      }
    }
    const event = mapAgentHookEvent(source, payload);
    if (event) {
      await dispatchTaskEvent(await withCodexContext(event, payload));
      if (source === "codex" && (event.status === "completed" || event.status === "interrupted")) {
        await forgetCodexPrompt(payload);
      }
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "任务提醒分发失败。");
  process.exitCode = 1;
}
