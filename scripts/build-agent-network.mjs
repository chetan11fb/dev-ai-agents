#!/usr/bin/env node
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const registryPath = resolve(root, "registry/marketplace.json");
const outputPath = resolve(root, "network/agent-network.json");
const registry = JSON.parse(await readFile(registryPath, "utf8"));
const agents = registry.components.filter((item) => item.type === "agent");
const manifest = {
  schemaVersion: "1.0",
  protocol: "devai-agent-network/v1",
  name: "DEV-AI Agent Network",
  publisher: registry.publisher,
  description: "Discoverable network of DEV-AI engineering agents. Invocation requires an explicitly configured model provider.",
  repository: registry.repository,
  registry: `https://raw.githubusercontent.com/${registry.publisher}/dev-ai-agents/${registry.defaultBranch}/registry/marketplace.json`,
  discovery: { manifest: "/.well-known/agent-network.json", agents: "/api/agents" },
  invocation: {
    method: "POST",
    urlTemplate: "/api/agents/{id}/invoke",
    requestSchema: "./schemas/invoke-request.schema.json",
    responseSchema: "./schemas/invoke-response.schema.json"
  },
  agents: agents.map((item) => ({
    id: item.id,
    name: item.id.replace(/[-_]/g, " ").replace(/\\b\\w/g, (c) => c.toUpperCase()),
    description: item.description || `${item.id.replace(/-/g, " ")} engineering agent from the DEV-AI catalog.`,
    version: item.version || "0.1.0",
    source: `${registry.repository}/blob/${registry.defaultBranch}/${item.path}`,
    promptPath: item.path,
    capabilities: [item.id.split("-")[0], "engineering-agent"],
    endpoint: `/api/agents/${encodeURIComponent(item.id)}/invoke`,
    inputSchema: "./schemas/invoke-request.schema.json",
    outputSchema: "./schemas/invoke-response.schema.json"
  }))
};
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, JSON.stringify(manifest, null, 2) + "\\n");
console.log(`Generated ${manifest.agents.length} agent entries: ${outputPath}`);
