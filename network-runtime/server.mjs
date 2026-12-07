#!/usr/bin/env node
import http from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const manifestPath = resolve(root, "network/agent-network.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || "0.0.0.0";
const maxBodyBytes = 40_000;
const timeoutMs = Math.min(Number(process.env.AGENT_TIMEOUT_MS || 60_000), 120_000);

function send(res, status, data, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" });
  res.end(type.startsWith("application/json") ? JSON.stringify(data) : data);
}
function readBody(req) {
  return new Promise((resolveBody, reject) => {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", chunk => {
      body += chunk;
      if (Buffer.byteLength(body) > maxBodyBytes) {
        reject(Object.assign(new Error("Request body too large"), { statusCode: 413 }));
        req.destroy();
      }
    });
    req.on("end", () => {
      try { resolveBody(JSON.parse(body || "{}")); }
      catch { reject(Object.assign(new Error("Invalid JSON body"), { statusCode: 400 })); }
    });
    req.on("error", reject);
  });
}
function publicManifest(req) {
  const base = process.env.PUBLIC_AGENT_BASE_URL || `${req.headers["x-forwarded-proto"] || "http"}://${req.headers.host || `localhost:${port}`}`;
  return { ...manifest, agents: manifest.agents.map(agent => ({ ...agent, endpoint: new URL(agent.endpoint, base).toString() })) };
}
async function invoke(agent, payload) {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  if (!apiKey || !model) {
    const error = new Error("Agent execution is not configured. Set OPENAI_API_KEY and OPENAI_MODEL; no mock response is returned.");
    error.statusCode = 503;
    throw error;
  }
  const promptFile = resolve(root, agent.promptPath);
  if (!promptFile.startsWith(root + sep)) throw Object.assign(new Error("Invalid agent prompt path"), { statusCode: 400 });
  const systemPrompt = await readFile(promptFile, "utf8");
  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\\/$/, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "authorization": `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: [payload.context ? `Project context:\\n${payload.context}\\n\\n` : "", payload.input].join("") }
        ],
        temperature: 0.2
      }),
      signal: controller.signal
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(result.error?.message || `Model provider returned HTTP ${response.status}`), { statusCode: 502 });
    const output = result.choices?.[0]?.message?.content;
    if (typeof output !== "string" || !output.trim()) throw Object.assign(new Error("Model provider returned an empty response"), { statusCode: 502 });
    return { agentId: agent.id, status: "completed", output, model, durationMs: Date.now() - started };
  } finally { clearTimeout(timer); }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  if (req.method === "GET" && ["/", "/network"].includes(url.pathname)) {
    return send(res, 200, await readFile(resolve(here, "public/index.html"), "utf8"), "text/html; charset=utf-8");
  }
  if (req.method === "GET" && ["/.well-known/agent-network.json", "/api/agent-network"].includes(url.pathname)) {
    return send(res, 200, publicManifest(req));
  }
  if (req.method === "GET" && url.pathname === "/api/agents") {
    return send(res, 200, { agents: publicManifest(req).agents });
  }
  const match = url.pathname.match(/^\\/api\\/agents\\/([^/]+)\\/invoke$/);
  if (req.method === "POST" && match) {
    let agentId;
    try { agentId = decodeURIComponent(match[1]); } catch { return send(res, 400, { error: "Invalid agent id" }); }
    const agent = manifest.agents.find(item => item.id === agentId);
    if (!agent) return send(res, 404, { error: "Agent not found" });
    try {
      const payload = await readBody(req);
      if (typeof payload.input !== "string" || !payload.input.trim() || payload.input.length > 20_000) {
        return send(res, 400, { error: "input is required and must be 1–20000 characters" });
      }
      if (payload.context !== undefined && (typeof payload.context !== "string" || payload.context.length > 20_000)) {
        return send(res, 400, { error: "context must be a string of at most 20000 characters" });
      }
      const result = await invoke(agent, payload);
      return send(res, 200, result);
    } catch (error) {
      const status = error.statusCode || (error.name === "AbortError" ? 504 : 500);
      return send(res, status, { agentId, status: "error", output: "", error: error.message });
    }
  }
  return send(res, 404, { error: "Not found" });
});

server.listen(port, host, () => {
  console.log(`DEV-AI Agent Network listening on http://${host}:${port}`);
  console.log(`Discovery manifest: http://${host}:${port}/.well-known/agent-network.json`);
  console.log(`Agents available: ${manifest.agents.length}`);
});
