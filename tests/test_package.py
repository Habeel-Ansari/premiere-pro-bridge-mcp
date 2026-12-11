import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile
import bridge


class Distribution(unittest.TestCase):
    def test_reproducible_panel(self):
        with tempfile.TemporaryDirectory() as folder:
            f = Path(folder) / "panel.ccx"
            with patch.object(bridge, "CCX", f):
                bridge.package()
                original = f.read_bytes()
                bridge.package()
                self.assertEqual(original, f.read_bytes())
            with zipfile.ZipFile(f) as archive:
                self.assertIsNone(archive.testzip())
                self.assertEqual(archive.namelist(), list(bridge.FILES))
                manifest = json.loads(archive.read("manifest.json"))
                self.assertEqual(manifest["host"]["app"], "premierepro")
                self.assertEqual(manifest["requiredPermissions"], {})
                self.assertEqual(manifest["id"], "org.premierebridge.mcp")
                self.assertIn(b"CaYaDev", archive.read("LICENSE"))

    def test_adobe_failure_with_zero_exit(self):
        with patch("bridge.subprocess.run") as run:
            run.return_value.stdout = "Failed to install, status = -267!"
            run.return_value.returncode = 0
            with self.assertRaises(SystemExit):
                bridge.adobe("install")

    def test_duplicate_registration_blocked(self):
        with patch("bridge.shutil.which", return_value="/bin/client"), patch("bridge.subprocess.run") as run:
            run.return_value.returncode = 0
            with self.assertRaises(SystemExit):
                bridge.configure("codex", "27", False)
            self.assertEqual(run.call_count, 1)

    def test_client_scope(self):
        with patch("bridge.shutil.which", return_value="/bin/client"), patch("bridge.subprocess.run") as run:
            bridge.configure("claude", "27", True)
            self.assertEqual(run.call_args.args[0][1:], ["mcp", "remove", "--scope", "user", "premiere-bridge"])
            bridge.configure("codex", "27", True)
            self.assertEqual(run.call_args.args[0][1:], ["mcp", "remove", "premiere-bridge"])

    def test_runtime_flags(self):
        with patch("bridge.shutil.which", return_value="/test path/node"), patch("bridge.subprocess.check_output", side_effect=["26", "/plugin data"]):
            args = bridge.runtime("27")
            self.assertIn("--permission", args)
            self.assertEqual([a for a in args if a.startswith("--allow-fs-write")], ["--allow-fs-write=/plugin data"])
            self.assertFalse(any(a.startswith(("--allow-net", "--allow-child-process")) for a in args))

    def test_macos_installer(self):
        with patch("bridge.sys.platform", "darwin"), patch("bridge.subprocess.run") as run:
            run.return_value.returncode = 0
            run.return_value.stdout = "Installation successful"
            bridge.adobe("install")
            self.assertEqual(run.call_args.args[0][1], "--install")
            self.assertIn("UnifiedPluginInstallerAgent.app", str(bridge.adobe_tool()))
