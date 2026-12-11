const test = require("node:test"),
  assert = require("node:assert/strict"),
  path = require("node:path"),
  fs = require("node:fs"),
  vm = require("node:vm");
const { spawnSync } = require("node:child_process");
const { valid, tools } = require("../panel/policy.js");
const { storagePath } = require("../paths.cjs");
const root = path.resolve(__dirname, "..");
const clip = { track: 0, index: 0, expectedName: "Test.mp4", seconds: 1 };
test("all tools require exact argument sets", () => {
  for (const [key, spec] of Object.entries(tools)) {
    const args = Object.fromEntries(
      Object.keys(spec).map((k) => [
        k,
        {
          name: "Test",
          duration: 1,
          itemId: "item-1",
          edge: "end",
          matchName: "ADBE Cross Dissolve",
          ...clip,
        }[k],
      ]),
    );
    assert.ok(valid(key, args), key);
    assert.ok(!valid(key, { ...args, extra: 1 }));
    for (const k of Object.keys(spec)) {
      const bad = { ...args };
      delete bad[k];
      assert.ok(!valid(key, bad));
    }
  }
});
test("command, path and prototype inputs fail closed", () => {
  for (const k of [
    "constructor",
    "__proto__",
    "tool_profile",
    "eval",
    "project_delete",
    ["timeline"],
  ])
    assert.ok(!valid(k, {}));
  for (const name of ["$(whoami)", "../file", "a\nb", "", null, "x".repeat(90)])
    assert.ok(!valid("sequence_create", { name }));
  for (const seconds of [-1, Infinity, NaN, 86401, "1"])
    assert.ok(!valid("clip_split", { ...clip, seconds }));
  assert.ok(!valid("clip_move", { ...clip, index: 0.2 }));
  assert.ok(!valid("clip_trim", { ...clip, edge: "middle" }));
  assert.ok(!valid("clip_insert", { seconds: 0, itemId: "../a" }));
});
test("OS paths are restricted to supported major versions", () => {
  assert.match(
    storagePath("27", "win32", "", { APPDATA: "D:\\User Data" }),
    /^D:\\User Data\\Adobe\\UXP\\PluginsStorage\\PPRO\\27\\External\\org.premierebridge.mcp\\PluginData$/,
  );
  assert.equal(
    storagePath("26", "darwin", "/Users/test"),
    "/Users/test/Library/Application Support/Adobe/UXP/PluginsStorage/PPRO/26/External/org.premierebridge.mcp/PluginData",
  );
  assert.throws(() => storagePath("../../", "darwin"));
  assert.throws(() => storagePath("27", "linux"));
});
test("no external permissions, network API, process launch or evaluation", () => {
  assert.deepEqual(require("../panel/manifest.json").requiredPermissions, {});
  for (const file of [
    "server.cjs",
    "paths.cjs",
    ...fs
      .readdirSync(path.join(root, "panel"))
      .filter((x) => x.endsWith(".js"))
      .map((x) => "panel/" + x),
  ]) {
    const js = fs.readFileSync(path.join(root, file), "utf8");
    new vm.Script(js);
    assert.doesNotMatch(
      js,
      /\b(fetch|WebSocket|XMLHttpRequest|eval|Function|child_process|openExternal|clipboard)\b|node:(net|http|tls|dgram)/,
    );
  }
});
function run(input) {
  return spawnSync(
    process.execPath,
    [
      "--permission",
      "--allow-fs-read=" + root,
      path.join(root, "server.cjs"),
      "27",
    ],
    { input, encoding: "utf8", timeout: 5000 },
  );
}
test("stdio discovery, malformed requests and disallowed calls", () => {
  const lines = [
    "{",
    ...["tools/list", "initialize", "tools/list", "tools/call", "ping"].map(
      (method, id) =>
        JSON.stringify({
          jsonrpc: "2.0",
          id,
          method,
          params: { name: "shell" },
        }),
    ),
  ];
  const r = run(lines.join("\n") + "\n");
  assert.equal(r.status, 0, r.stderr);
  const m = r.stdout
    .trim()
    .split("\n")
    .map((x) => JSON.parse(x));
  assert.equal(m[0].error.code, -32700);
  assert.equal(m[1].error.code, -32601);
  assert.equal(m[2].result.serverInfo.name, "premiere-bridge-mcp");
  assert.deepEqual(
    m[3].result.tools.map((x) => x.name),
    Object.keys(tools),
  );
  assert.equal(m.find((x) => x.id === 3).result.isError, true);
  assert.deepEqual(m.find((x) => x.id === 4).result, {});
});
test("oversized input stops the server", () =>
  assert.equal(run("x".repeat(17000)).status, 1));
test("panel rejects locked, stale, wrong-project, expired and malformed requests", async () => {
  const clicks = {},
    project = { name: "test", path: "/test", getSequences: () => [] };
  let now = 1000,
    poll,
    queue = [],
    responses = [];
  const context = {
    Date: { now: () => now },
    document: {
      getElementById: (id) => ({
        addEventListener: (e, f) => (clicks[id] = f),
      }),
    },
    setInterval: (f) => (poll = f),
    require: (n) =>
      n === "./policy.js"
        ? { valid }
        : n === "./ppro.js"
          ? { getActiveProject: () => project }
          : {
              storage: {
                localFileSystem: {
                  getDataFolder: () => ({
                    getEntries: () => queue,
                    createFile: () => ({
                      write: (r) => responses.push(JSON.parse(r)),
                    }),
                  }),
                },
              },
            },
  };
  vm.runInNewContext(
    fs.readFileSync(path.join(root, "panel/panel.js"), "utf8"),
    context,
  );
  async function request(time, name = "project_info") {
    queue = [
      {
        name: "q-" + "0".repeat(32) + ".json",
        isFile: true,
        getMetadata: () => ({ size: 100 }),
        read: () => JSON.stringify({ name, args: {}, time }),
        delete: () => {},
      },
    ];
    await poll();
  }
  await request(now);
  assert.equal(responses.length, 0);
  await clicks.arm();
  await request(999);
  assert.equal(responses.length, 0);
  await request(now);
  assert.equal(responses.pop().data.name, "test");
  await request(now, "shell");
  assert.ok(responses.pop().error);
  project.path = "/other";
  await request(now);
  assert.ok(responses.pop().error);
  await request(now);
  assert.equal(responses.length, 0);
  await clicks.arm();
  now += 600001;
  await request(now);
  assert.equal(responses.length, 0);
  await clicks.arm();
  clicks.stop();
  await request(now);
  assert.equal(responses.length, 0);
});
