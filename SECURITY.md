# Security model

## Trust boundary

Run the bridge only on a personal, trusted machine. The panel requests no extra UXP permissions. It polls its private plugin data folder when armed. The stdio server uses Node's permission flags to read its source directory and read/write the plugin data folder. It opens no network listener, starts no shell and exposes no generic code, file export, save or project deletion tool. Python installation is separate and invokes Adobe and client CLIs.

The UXP panel and MCP server validate arguments independently. Each request has a random filename and a short freshness window. The project guard checks the saved path. Arming lasts ten minutes. Lock stops new requests. In-flight actions can finish. Closing or hiding a panel is not a substitute for Lock.

## Residual risks

- The queue does not authenticate processes under the same OS account. Local programs with folder access can submit or forge requests or read results. Random filenames are for correlation. Node permissions are defense in depth, not a security sandbox.
- Agent clients can send returned names, times and other metadata to their providers. Treat imported text as untrusted data. Review client permissions before arming.
- The active sequence can change within a project. Another process can also modify a project at the same path. Use only one client and avoid simultaneous manual edits.
- The bridge cannot guarantee atomic host operations. Split is a multi-step operation. A failure may leave a partial edit or altered links. Work on a duplicate and keep backups. Inspect Premiere before retrying.
- A crash can leave small request or response files in plugin storage. The server normally removes its own files on completion. Older requests are ignored.
- No independent security audit has been performed. The beta does not claim protection against a compromised user account, malicious local software or unknown Adobe or Node vulnerabilities.

## Reporting

Use GitHub **Report a vulnerability** if enabled. Otherwise open a minimal issue asking the maintainer for a private channel. Do not include exploitation details, tokens, real media, private names or machine paths in public issues. Include affected versions, impact and a synthetic reproduction in private.
