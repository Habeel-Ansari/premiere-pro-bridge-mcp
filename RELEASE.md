# GitHub release checklist

**Repository** — `premiere-pro-bridge-mcp`

**About** — Local Adobe Premiere Pro MCP server for Codex and Claude Code. Edit timelines, trim and split clips, add markers and apply transitions through a UXP panel.

**Topics** — `premiere-pro`, `adobe-premiere-pro`, `premiere-pro-mcp`, `mcp`, `mcp-server`, `model-context-protocol`, `uxp`, `video-editing`, `claude-code`, `codex`, `video-automation`

**Release title** — Premiere Bridge MCP v0.1.0-beta.1 · Local timeline editing for Adobe Premiere Pro

1. Publish only this repository. Do not include any parent folder. Use the About text and topics above. Enable private vulnerability reporting in repository settings.
2. Check the hosted test matrix. Verify the license notice, clean working tree and tag. Compare the final build with the release checksums.
3. Create a GitHub prerelease for `v0.1.0-beta.1`. Attach the full source ZIP, CCX panel and SHA-256 file. Users need the server source as well as the panel.
4. Use the summary below. Keep platform limitations visible. The CCX is for independent distribution. Adobe Marketplace submission and approval are separate.

## Suggested release notes

Premiere Bridge MCP connects Adobe Premiere Pro to local MCP clients through a UXP panel. The first beta includes 11 tools for inspecting timelines, creating sequences, inserting clips, adding markers, trimming, moving, splitting and applying video transitions.

Tested on Windows with Premiere Pro 27.0.1.7. Premiere 26 and macOS remain experimental. Start on a duplicate sequence. Multi-step splits can require several Undo actions. The panel trusts local processes under your account while armed. Read SECURITY.md before use.
