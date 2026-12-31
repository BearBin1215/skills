import { appendFileSync } from "node:fs";

export const inject = ["llm"];

export async function apply(ctx, { llm, steps, trace }) {
  const { LlmAdapter } = await import(llm);
  class Fixture extends LlmAdapter {
    index = 0;
    async resolveModel(provider, id) { return { provider, id, name: id }; }

    async *stream(request) {
      const step = steps[this.index++];
      if (!step) {
        yield { type: "block-start", index: 0, blockType: "text" };
        yield { type: "text-delta", index: 0, text: "done" };
        yield { type: "block-end", index: 0, block: { type: "text", text: "done" } };
        yield { type: "finish", reason: { kind: "stop" } };
        return;
      }
      const { name, args } = step;
      const tool = request.tools?.find(t => t.name === name);
      // 固定参数能绕过模型对声明的理解，先排查未编译的 defineTool 简写。
      const schema = tool?.parameters;
      const shorthand = schema && !schema.properties && Object.keys(args).some(key =>
        Object.hasOwn(schema, key) && typeof schema[key]?.type === "string");
      const status = !tool ? "missing" : shorthand ? "shorthand" : "visible";
      appendFileSync(trace, status + "\n");
      if (status !== "visible") throw new Error("Invalid tool declaration at step " + this.index);
      const id = "fixture-" + this.index;
      const json = JSON.stringify(args);
      yield { type: "block-start", index: 0, blockType: "tool-call" };
      yield { type: "tool-call-delta", index: 0, id, name, argumentsDelta: json };
      yield { type: "block-end", index: 0, block: { type: "tool-call", id, name, arguments: json } };
      yield { type: "finish", reason: { kind: "tool-calls" } };
    }
  }
  ctx.effect(() => ctx.llm.registerAdapter(["local-fixture"], new Fixture()));
}
