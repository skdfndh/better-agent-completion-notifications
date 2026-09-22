import type { AgentSource, TaskEvent, TaskStatus } from "./types.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

function nestedText(payload: Record<string, unknown>, key: string, nestedKey: string): string | undefined {
  const nested = payload[key];
  return isRecord(nested) ? text(nested[nestedKey]) : undefined;
}

function createEvent(
  source: AgentSource,
  sessionId: string,
  turnId: string,
  eventName: string,
  status: TaskStatus,
  title: string,
  summary: string,
  occurredAt: string,
): TaskEvent {
  return {
    taskId: sessionId,
    sessionId,
    eventId: `${source}:${sessionId}:${turnId}:${eventName}`,
    source,
    status,
    title,
    summary,
    occurredAt,
  };
}

function mapStandardHook(source: Exclude<AgentSource, "dsh">, payload: Record<string, unknown>, occurredAt: string): TaskEvent | undefined {
  const hookEventName = text(payload.hook_event_name);
  const sessionId = text(payload.session_id);
  const turnId = text(payload.turn_id);
  if (!hookEventName || !sessionId || !turnId) return undefined;

  const labels = source === "codex"
    ? {
      Stop: ["completed", "Codex 本轮已结束", "Codex 已结束当前对话轮次，不代表整个会话或项目已经完成。"],
      PermissionRequest: ["needs_authorization", "Codex 等待授权", "Codex 正在等待你的授权。"],
      Interrupt: ["interrupted", "Codex 任务已中断", "Codex 当前任务轮次已被中断。"],
    }
    : {
      Stop: ["completed", "Antigravity 本轮已结束", "Antigravity 已结束当前对话轮次，不代表整个会话或项目已经完成。"],
      PermissionRequest: ["needs_authorization", "Antigravity 等待授权", "Antigravity 正在等待你的授权。"],
      Interrupt: ["interrupted", "Antigravity 任务已中断", "Antigravity 当前任务轮次已被中断。"],
    };
  const mapped = labels[hookEventName as keyof typeof labels];
  if (!mapped) return undefined;

  return createEvent(source, sessionId, turnId, hookEventName, mapped[0] as TaskStatus, mapped[1], mapped[2], occurredAt);
}

function mapAntigravityStop(payload: Record<string, unknown>, occurredAt: string): TaskEvent | undefined {
  const conversationId = text(payload.conversationId);
  const executionNum = typeof payload.executionNum === "number" || typeof payload.executionNum === "string"
    ? String(payload.executionNum)
    : undefined;
  const terminationReason = text(payload.terminationReason);
  if (payload.fullyIdle !== true || !conversationId || !executionNum || !terminationReason) return undefined;

  const status = terminationReason === "model_stop"
    ? "completed"
    : terminationReason === "error" || terminationReason === "max_steps_exceeded"
      ? "failed"
      : "interrupted";
  const title = status === "completed"
    ? "Antigravity 本轮已结束"
    : status === "failed"
      ? "Antigravity 任务执行失败"
      : "Antigravity 任务已中断";
  const summary = status === "completed"
    ? "Antigravity 已结束当前对话轮次。"
    : status === "failed"
      ? "Antigravity 当前任务轮次执行失败。"
      : "Antigravity 当前任务轮次已中断。";
  return createEvent("antigravity", conversationId, executionNum, `Stop:${terminationReason}`, status, title, summary, occurredAt);
}

function mapDshHook(payload: Record<string, unknown>, occurredAt: string): TaskEvent | undefined {
  const bridgeSessionId = text(payload.session_id);
  const bridgeTurnId = text(payload.turn_id);
  if (text(payload.hook_event_name) === "Stop" && bridgeSessionId && bridgeTurnId) {
    return createEvent(
      "dsh",
      bridgeSessionId,
      bridgeTurnId,
      "bridge:Stop",
      "completed",
      "DSH 本轮已结束",
      "DSH 已结束当前对话轮次，不代表整个会话或项目已经完成。",
      occurredAt,
    );
  }

  const eventName = text(payload.event);
  const sessionId = nestedText(payload, "session", "id");
  const turnId = nestedText(payload, "turn", "id");
  if (!eventName || !sessionId || !turnId) return undefined;

  if (eventName === "turn/end") {
    const reason = text(payload.reason);
    const statusByReason: Record<string, TaskStatus> = {
      completed: "completed",
      error: "failed",
      failed: "failed",
      aborted: "interrupted",
      interrupted: "interrupted",
    };
    const status = reason ? statusByReason[reason] : undefined;
    if (!status) return undefined;
    const title = status === "completed" ? "DSH 本轮已结束" : status === "failed" ? "DSH 任务执行失败" : "DSH 任务已中断";
    const summary = status === "completed" ? "DSH 已结束当前对话轮次。" : status === "failed" ? "DSH 当前任务轮次执行失败。" : "DSH 当前任务轮次已中断。";
    return createEvent("dsh", sessionId, turnId, `${eventName}:${reason}`, status, title, summary, occurredAt);
  }

  if (eventName === "approval/asked") {
    return createEvent("dsh", sessionId, turnId, eventName, "needs_authorization", "DSH 等待授权", "DSH 正在等待你的授权。", occurredAt);
  }

  if (eventName === "agent/error") {
    return createEvent("dsh", sessionId, turnId, eventName, "failed", "DSH 任务执行失败", "DSH 当前任务轮次执行失败。", occurredAt);
  }

  return undefined;
}

export function mapAgentHookEvent(source: AgentSource, payload: unknown, occurredAt = new Date().toISOString()): TaskEvent | undefined {
  if (!isRecord(payload)) return undefined;
  if (source === "dsh") return mapDshHook(payload, occurredAt);
  if (source === "antigravity" && ("conversationId" in payload || "executionNum" in payload || "fullyIdle" in payload)) {
    return mapAntigravityStop(payload, occurredAt);
  }
  return mapStandardHook(source, payload, occurredAt);
}
