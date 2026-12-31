// 供 sdk-fixture 的单轮顺序调用使用。每个声明审批的步骤只接受一次匹配的请求。
import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";

export function approvalProbe(sessionId, steps, { allowOnce = false } = {}) {
  const expected = new Map();
  for (const [i, step] of steps.entries()) {
    if (step.approval === undefined) continue;
    assert(["allowed-once", "rejected"].includes(step.approval), "Unknown approval outcome");
    assert(allowOnce || step.approval !== "allowed-once", "Granting approval requires explicit opt-in (--allow-once)");
    expected.set("fixture-" + (i + 1), step);
  }
  const calls = new Map();
  const answered = new Set();
  let unexpected = false;
  return {
    onNotification({ method, params }) {
      if (method !== "session.event" || params.sessionId !== sessionId) return;
      const { type, data } = params.event;
      if (type === "tool/call") calls.set(data.callId, data);
      if (type === "tool/result") calls.delete(data.message.toolCallId);
    },
    async onRequest(method, params) {
      const { callId, toolName } = params;
      const step = expected.get(callId);
      const call = calls.get(callId);
      if (method !== "approval/request" || params.sessionId !== sessionId || !step || answered.has(callId) ||
          toolName !== step.name || call?.name !== toolName || !isDeepStrictEqual(JSON.parse(call.arguments), step.args)) {
        unexpected = true;
        return { outcome: "rejected" };
      }
      answered.add(callId);
      return { outcome: step.approval };
    },
    checkResult(id, code) {
      assert(!unexpected, "Unexpected approval request (rejected)");
      const step = expected.get(id);
      if (!step) return;
      assert(answered.has(id), id + " missing approval/request" + (code ? " (" + code + ")" : ""));
      if (step.approval === "rejected") assert.equal(code, "APPROVAL_REJECTED", id + " rejection mismatch");
    },
    verify(events) {
      assert(!unexpected, "Unexpected approval request (rejected)");
      assert.equal(answered.size, expected.size, "Missing approval/request");
      const asks = events.filter(e => e.type === "approval/asked").map(e => e.data);
      const decisions = events.filter(e => e.type === "approval/decided").map(e => e.data);
      for (const [id, step] of expected) {
        const ask = asks.find(a => a.callId === id && a.toolName === step.name);
        assert(ask && decisions.some(d => d.id === ask.id && d.outcome === step.approval), id + " approval mismatch");
      }
      assert.equal(asks.length, expected.size, "Unexpected approval count");
      assert.equal(decisions.length, expected.size, "Unexpected decision count");
    },
  };
}
