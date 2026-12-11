# Contributing

Run the offline checks in [TESTING.md](TESTING.md). A working Adobe installation is only needed for host tests. Submit one focused pull request per change. Include the host build, operating system and whether a change was verified in Premiere or with mocks.

Keep the runtime dependency-free. Update the allowlist in panel/policy.js, tool descriptions and schemas in server.cjs, the appropriate panel handler, tests and README together. Keep paths out of tool arguments. Reject unsafe inputs before a transaction. Document every new permission or irreversible operation.

Use synthetic test media. Never commit customer footage, rendered projects, logs, client configuration or credentials. Retain upstream MIT notices in source and CCX packages. By contributing you agree to license your contribution under the MIT license in this repository.
