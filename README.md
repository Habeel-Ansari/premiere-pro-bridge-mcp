# Premiere Bridge MCP

**A local Adobe Premiere Pro MCP server for Codex, Claude Code and other stdio clients.** Inspect sequences, place clips, add markers, trim, split, move and apply video transitions through a UXP panel.

**0.1.0 beta** · [11 tools](#tools) · [Security model](SECURITY.md) · [Test results](TESTING.md) · [MIT](LICENSE)

Premiere Bridge MCP is an independent community project. Adobe does not sponsor or endorse it.

## Try it on a duplicate sequence

1. Install the panel and register your client using the commands below.
2. Open a saved project and duplicate the sequence you plan to edit. Activate the duplicate.
3. In **Window → UXP Plugins → Premiere Bridge MCP**, choose **Arm for 10 min**. Check the project name and leave the panel open.
4. Start a new client session. Ask *“Use premiere-bridge to inspect my active timeline. List the first five clips and their start times. Make no changes.”*
5. For a first edit, try *“Add a marker named Review at 3 seconds. Read back the marker list.”*
6. Choose **Lock** before switching projects. Review changes and save in Premiere.

The panel starts locked. While armed, other processes under the same OS account can submit allowed requests. Use one client at a time. A split can require several Undo steps.

## Install

Tested on Windows with Premiere Pro 2027 (27.0.1.7), Node.js 26.15 and Python 3.13. Use Node 26 or later and Python 3.10 or later. Premiere 26 and macOS have experimental paths only. The default targets Premiere 27. No npm or pip packages are required.

Download and extract the entire source archive to a permanent, user-controlled folder. Run these commands from its root. Keep the directory in place because the client launches the server from it. The Adobe Creative Cloud desktop app supplies [Adobe’s installer](https://helpx.adobe.com/ca/creative-cloud/apps/integration-with-other-apps/manage-plugins/install-plugins-using-upia-tool.html).

### Windows

With the native client executables on PATH, run

```powershell
python bridge.py install --client codex --client claude
```

Omit either client flag to register only the other. Run `python bridge.py install` for the panel alone. Restart Premiere if the panel does not appear. For an independent panel install, run `python bridge.py build` and double-click `dist/PremiereBridge.ccx`. Do not install the CCX twice.

### macOS · experimental

```sh
python3 bridge.py install --client codex
```

The installer uses Adobe UPIA and the per-user Application Support directory. Live verification on macOS is still needed. Use `--major 26` for Premiere 26 when connecting a client. See [testing](TESTING.md) before working with real footage.

### Connect an existing install

```sh
python bridge.py connect --client codex --client claude
python bridge.py config
```

The second command prints a local stdio configuration for manual setup. Keep its paths private. For clients installed through shell wrappers, use the printed executable and argument array with the client’s documented MCP settings. The installer expects native CLIs and uses user scope. It does not change workspace trust or ask for API keys. If one client fails, retry only the missing client. Verify with `codex mcp get premiere-bridge` or `claude mcp get premiere-bridge` in an already trusted workspace.

## Tools

All positions are absolute timeline seconds unless stated otherwise. Video track and clip indexes start at zero. Read `timeline` before each edit. The target fields are `track`, `index` and `expectedName` copied from the current clip name. Names alone cannot distinguish identical clips.

| Tool | Arguments in addition to the target where indicated | Result |
| --- | --- | --- |
| `project_info` | None | Project name and sequences |
| `project_items` | None | First 500 non-bin item names and IDs |
| `timeline` | None | Active sequence, up to 500 video clips and marker names |
| `sequence_create` | `name` | New sequence using Premiere defaults |
| `marker_add` | `name`, `seconds` | Sequence comment marker |
| `clip_insert` | `itemId`, `seconds` | Insert imported material on V1/A1. May shift later clips |
| `clip_trim` | Target, `edge` (start or end), `seconds` | Shorten one edge without rippling |
| `clip_move` | Target, `seconds` | Move on the same track, rejecting occupied destinations |
| `clip_split` | Target, `seconds` | Frame-snapped split using trim and clone operations |
| `transition_list` | None | Installed video transition match names |
| `transition_apply` | Target, `edge`, `matchName`, `duration` in seconds | Single-sided video transition |

For example, after checking the active timeline, an inward trim of the first clip on V1 can use

```json
{"track":0,"index":0,"expectedName":"Sample.mp4","edge":"end","seconds":3}
```

New sequence and marker names accept letters, digits, spaces, periods, commas, underscores and hyphens, up to 80 characters. Use ordinary forward, normal-speed footage. Audio companions are inferred from matching project item and boundaries. Verify sync and linking yourself, especially after splits. Avoid nested, retimed, multicam or separately edited audio in this beta.

## Troubleshooting and removal

- **No confirmation** — check that the panel is visible, armed and showing the right project. Inspect the timeline before retrying. A timed-out operation might have completed.
- **Tool missing** — restart the MCP client, check the major version and confirm the extracted folder has not moved.
- **Adobe installer failure** — open Creative Cloud and check its plugin list. The CLI can report an error even with process exit code zero. Localized installer output may require manual verification.
- **Remove** — run the command below with the client flags you originally selected. It removes those registrations and the panel. Keep the source folder until removal succeeds.

```sh
python bridge.py uninstall --client codex --client claude
```

Use `disconnect` instead of `uninstall` to leave the panel installed. These commands target the name `premiere-bridge`. Verify ownership first if you already used that name. They do not delete your Premiere projects or source files.

## Development and attribution

See [contributing](CONTRIBUTING.md) and [testing](TESTING.md). Derived from [CaYatur/PremiereProMCP](https://github.com/CaYatur/PremiereProMCP/tree/8873ec2c4a171fa6cc6f229a4850b67aafb3f1e6) under the MIT license. The panel includes adapted host helpers and split logic. The bridge uses a local file queue and a fixed tool catalog. The upstream WebSocket relay, PowerShell text renderer, npm dependency tree and dynamic tool profiles are omitted.
