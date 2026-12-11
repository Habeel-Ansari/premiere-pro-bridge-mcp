# Test plan and beta evidence

## Offline

From the repository root with Node 26 and Python 3.10+ on PATH, run

```sh
node --test tests/security.test.cjs
python -m unittest discover -s tests
python bridge.py build
```

The JavaScript suite tests the allowlist, malformed messages, protocol discovery, platform paths, input limits, lock expiry and project switching. The Python suite covers the package contents, repeatable builds, permission flags, client registration checks and Adobe installer responses. The mocked installer failure is deliberate. These tests make no network requests and need no Adobe account. The included GitHub Actions workflow runs offline checks on Windows, macOS and Linux. Linux is a CI target only.

## Live test with disposable media

Use a new saved project called **BridgeQA.prproj**. Do not use private footage. Generate test media with FFmpeg or create equivalent short clips.

```sh
ffmpeg -n -f lavfi -i testsrc2=size=640x360:rate=30:duration=4 -c:v libx264 -pix_fmt yuv420p Sample.mp4
ffmpeg -n -f lavfi -i testsrc2=size=640x360:rate=24000/1001:duration=6 -f lavfi -i anullsrc=r=48000:cl=stereo -t 6 -c:v libx264 -c:a aac Paired.mp4
```

Import the clips, open the panel and arm it. Use Premiere 27 and an English installation with Cross Dissolve available. Run each edit test once on the disposable project. Do not run Python with optimizations that disable assertions.

```sh
python tests/live.py --edit
python tests/live.py --edit --paired
```

The script checks the project name and creates fresh sequences. It rejects an existing test sequence. Verify the saved result in Premiere. Each new sequence should have a marker, a single-sided dissolve and two consecutive pieces spanning approximately seconds 1–4 with a cut at second 2. Confirm the paired audio boundaries and source in/out points manually. Both tests reject an overlapping move and stale clip name. Choose Lock when finished.

## Observed results for 0.1.0 beta

| Environment | Evidence |
| --- | --- |
| Windows, Premiere 27.0.1.7, Node 26.15.0 | Adobe installation and removal succeeded. All 11 tools completed on synthetic footage. |
| Video and stereo audio | Saved audio/video intervals matched at 1.001–2.002 and 2.002–4.004 seconds. Source ranges were 0–1.001 and 1.001–3.003 seconds. Two video transitions were found across the two test sequences. |
| Codex and Claude Code | Native command-line registration and removal passed with isolated configuration directories. The live host test used a local stdio test harness. No model account was used for live edits. |
| Windows offline tests | 7 JavaScript and 6 Python tests passed. |
| macOS, Premiere 26 | Path and command tests only. Live Adobe verification pending. |
| Hosted CI | Workflow included. No GitHub run before publication. |

For a macOS acceptance test, verify Adobe installation, CCX loading, the actual PluginData location, registration, both live media cases, lock behavior and full removal on a Mac. Do not promote macOS support to verified until those steps pass.
