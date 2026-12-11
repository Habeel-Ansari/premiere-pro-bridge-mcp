"""Package, install and remove Premiere Bridge MCP. No shell interpolation."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parent
ID = "premiere-bridge"
TITLE = "Premiere Bridge MCP"
FILES = ("manifest.json", "index.html", "panel.js", "policy.js", "ppro.js",
         "edit.js", "split.js", "LICENSE")
CCX = ROOT / "dist" / "PremiereBridge.ccx"


def package():
    CCX.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(CCX, "w") as z:
        for name in FILES:
            f = ROOT / "panel" / name
            if f.is_symlink() or not f.is_file():
                raise ValueError(name)
            zi = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            zi.create_system = 3
            zi.external_attr = 0o100644 << 16
            z.writestr(zi, f.read_bytes(), compress_type=zipfile.ZIP_DEFLATED)
    print(CCX)


def adobe_tool():
    base = Path(os.environ.get("CommonProgramFiles", r"C:\Program Files\Common Files")) if sys.platform == "win32" else Path("/Library/Application Support")
    folder = base / "Adobe/Adobe Desktop Common/RemoteComponents/UPI/UnifiedPluginInstallerAgent"
    return folder / ("UnifiedPluginInstallerAgent.exe" if sys.platform == "win32" else "UnifiedPluginInstallerAgent.app/Contents/MacOS/UnifiedPluginInstallerAgent")


def adobe(action):
    prefix = "/" if sys.platform == "win32" else "--"
    cmd = [str(adobe_tool()), prefix + action, str(CCX) if action == "install" else TITLE]
    result = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, errors="replace", text=True)
    print(result.stdout)
    if result.returncode or "successful" not in result.stdout.lower() or "failed" in result.stdout.lower():
        raise SystemExit("Adobe did not confirm success. Check Creative Cloud before retrying.")


def runtime(major):
    node = shutil.which("node")
    if not node and sys.platform == "win32":
        node = str(Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "nodejs/node.exe")
    if not node or int(subprocess.check_output([node, "-p", "process.versions.node.split('.')[0]"], text=True)) < 26:
        raise SystemExit("Install Node.js 26 or newer.")
    data = subprocess.check_output([node, "-p", "require('./paths.cjs').storagePath(process.argv[1])", major], cwd=ROOT, text=True).strip()
    return [node, "--permission", "--allow-fs-read=" + str(ROOT),
            "--allow-fs-read=" + data, "--allow-fs-write=" + data,
            str(ROOT / "server.cjs"), major]


def configure(client, major, remove):
    exe = shutil.which(client)
    if not exe or Path(exe).suffix.lower() in (".bat", ".cmd"):
        raise SystemExit("Install the native " + client + " CLI on PATH.")
    scope = ["--scope", "user"] if client == "claude" else []
    if remove:
        cmd = [exe, "mcp", "remove", *scope, ID]
    else:
        if subprocess.run([exe, "mcp", "get", ID], capture_output=True).returncode == 0:
            raise SystemExit("Existing premiere-bridge registration. Check it before replacing.")
        cmd = [exe, "mcp", "add", *scope, ID, "--", *runtime(major)]
    subprocess.run(cmd, check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["build", "install", "uninstall", "connect", "disconnect", "config"])
    parser.add_argument("--major", choices=["26", "27"], default="27")
    parser.add_argument("--client", action="append", choices=["codex", "claude"], default=[])
    a = parser.parse_args()
    if a.action in ("build", "install"):
        package()
    if a.action == "build":
        return
    if sys.platform not in ("win32", "darwin"):
        parser.error("Premiere requires Windows or macOS")
    if a.action == "config":
        node, *args = runtime(a.major)
        print(json.dumps({"mcpServers": {ID: {"command": node, "args": args}}}, indent=2))
        return
    if a.action in ("connect", "disconnect") and not a.client:
        parser.error("Select at least one --client")
    if a.action == "install":
        adobe("install")
    for client in dict.fromkeys(a.client):
        configure(client, a.major, a.action in ("disconnect", "uninstall"))
    if a.action == "uninstall":
        adobe("remove")


if __name__ == "__main__":
    main()
