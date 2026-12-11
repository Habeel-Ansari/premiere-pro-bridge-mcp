"use strict";
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { tools, valid } = require("./panel/policy.js");
const { storagePath } = require("./paths.cjs");
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function storage() {
  const dir = storagePath(process.argv[2]);
  if (
    !fs.existsSync(dir) ||
    fs.realpathSync(dir).toLowerCase() !== dir.toLowerCase()
  )
    throw Error("Open Premiere Bridge MCP first.");
  return dir;
}
async function call(name, args) {
  if (typeof name !== "string" || !valid(name, args))
    throw Error("Invalid tool or parameters");
  const dir = storage(),
    id = crypto.randomBytes(16).toString("hex") + ".json";
  const q = path.join(dir, "q-" + id),
    r = path.join(dir, "r-" + id);
  fs.writeFileSync(q, JSON.stringify({ name, args, time: Date.now() }), {
    flag: "wx",
  });
  try {
    for (let i = 0; i < 65; i++) {
      await delay(200);
      if (!fs.existsSync(r)) continue;
      const st = fs.lstatSync(r);
      if (st.nlink !== 1 || !st.isFile() || st.size > 512000)
        throw Error("Invalid response");
      let result;
      try {
        result = JSON.parse(fs.readFileSync(r, "utf8"));
      } catch {
        continue;
      }
      if (result.error) throw Error("Panel declined request");
      return result.data;
    }
    throw Error("No confirmation. Check Premiere before retrying.");
  } finally {
    for (const f of [q, r])
      try {
        fs.unlinkSync(f);
      } catch {}
  }
}
const descriptions = [
  "List sequences in the armed project",
  "List imported media IDs and names",
  "Inspect active sequence video clips and markers",
  "Create a new sequence",
  "Add a comment marker",
  "Insert imported item at seconds on V1 and A1",
  "Trim inward to absolute timeline seconds",
  "Move to absolute seconds in an empty part of the same track",
  "Split at absolute seconds. Multiple undo steps. Use a duplicate sequence.",
  "List installed video transitions",
  "Apply a single-sided video transition using its match name",
];
const catalog = Object.entries(tools).map(([name, spec], i) => ({
  name,
  description: descriptions[i],
  inputSchema: {
    type: "object",
    properties: Object.fromEntries(
      Object.entries(spec).map(([k, type]) => [k, { type }]),
    ),
    required: Object.keys(spec),
    additionalProperties: false,
  },
  annotations: {
    readOnlyHint: i < 3 || name === "transition_list",
    destructiveHint: i >= 5 && name !== "transition_list",
    openWorldHint: false,
  },
}));
const send = (m) =>
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n");
let busy = false,
  ready = false;
async function request(line) {
  let m;
  try {
    m = JSON.parse(line);
  } catch {
    return send({ id: null, error: { code: -32700, message: "Parse error" } });
  }
  if (!m || m.jsonrpc !== "2.0" || !["number", "string"].includes(typeof m.id))
    return;
  const { id, method, params } = m;
  if (method === "initialize") {
    ready = true;
    return send({
      id,
      result: {
        protocolVersion: [
          "2024-11-05",
          "2025-03-26",
          "2025-06-18",
          "2025-11-25",
        ].includes(params?.protocolVersion)
          ? params.protocolVersion
          : "2025-11-25",
        capabilities: { tools: {} },
        serverInfo: { name: "premiere-bridge-mcp", version: "0.1.0" },
      },
    });
  }
  if (method === "ping") return send({ id, result: {} });
  if (ready && method === "tools/list")
    return send({ id, result: { tools: catalog } });
  if (!ready || method !== "tools/call")
    return send({ id, error: { code: -32601, message: "Unavailable" } });
  if (busy) return send({ id, error: { code: -32000, message: "Busy" } });
  busy = true;
  try {
    const data = await call(params?.name, params?.arguments ?? {});
    send({
      id,
      result: { content: [{ type: "text", text: JSON.stringify(data) }] },
    });
  } catch (e) {
    send({
      id,
      result: {
        isError: true,
        content: [
          { type: "text", text: e.code ? "Storage unavailable" : e.message },
        ],
      },
    });
  } finally {
    busy = false;
  }
}
let b = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => {
  b += c;
  let i;
  while ((i = b.indexOf("\n")) >= 0) {
    if (i > 16384) process.exit(1);
    request(b.slice(0, i));
    b = b.slice(i + 1);
  }
  if (b.length > 16384) process.exit(1);
});
