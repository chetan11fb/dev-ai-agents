import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("network manifest is valid and every agent maps to a source prompt", async () => {
  const manifest = JSON.parse(await readFile(new URL("../../network/agent-network.json", import.meta.url), "utf8"));
  assert.equal(manifest.protocol, "devai-agent-network/v1");
  assert.ok(manifest.agents.length > 0);
  const ids = new Set();
  for (const agent of manifest.agents) {
    assert.ok(agent.id && agent.name && agent.endpoint && agent.promptPath);
    assert.ok(!ids.has(agent.id), `duplicate agent id: ${agent.id}`);
    ids.add(agent.id);
    await readFile(new URL("../../" + agent.promptPath, import.meta.url), "utf8");
  }
});

test("well-known discovery manifest stays in sync with generated manifest", async () => {
  const primary = await readFile(new URL("../../network/agent-network.json", import.meta.url), "utf8");
  const discovery = await readFile(new URL("../../.well-known/agent-network.json", import.meta.url), "utf8");
  assert.equal(JSON.stringify(JSON.parse(discovery)), JSON.stringify(JSON.parse(primary)));
});
