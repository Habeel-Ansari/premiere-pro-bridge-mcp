const path = require("node:path"),
  os = require("node:os");
function storagePath(
  major,
  platform = process.platform,
  home = os.homedir(),
  env = process.env,
) {
  if (!["26", "27"].includes(major))
    throw Error("Use Premiere major version 26 or 27");
  const p = platform === "win32" ? path.win32 : path.posix;
  const base =
    platform === "win32"
      ? env.APPDATA
      : platform === "darwin"
        ? p.join(home, "Library", "Application Support")
        : null;
  if (!base || !p.isAbsolute(base)) throw Error("Unsupported host");
  return p.join(
    base,
    "Adobe",
    "UXP",
    "PluginsStorage",
    "PPRO",
    major,
    "External",
    "org.premierebridge.mcp",
    "PluginData",
  );
}
module.exports = { storagePath };
