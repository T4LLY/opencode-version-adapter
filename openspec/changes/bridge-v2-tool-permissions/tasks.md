## 1. Bridge

- [x] 1.1 Capture the native plugin assertion API and translate normalized permission requests using actual tool execution identity.
- [x] 1.2 Cover registered execution, absent channels, receiver binding, denial/correction, and unexpected failures.

## 2. Validation

- [x] 2.1 Run focused tests and review the mapping against pinned primary sources.
- [x] 2.2 Run repository checks and the consumer registered-tool integration; record limitations before commit.

## Verification evidence (2026-11-03)

- `npm run check`, `npm test`, and `openspec validate --all --strict` (6 changes) passed.
- The consumer installed the local package tarball, then passed its real registered-tool probe against the published OpenCode 2.1.4 server: command-only optional arguments, native permission allow and denial through the captured registered execution closure, and default timeout forwarding. No synthetic approval callback or pre-authorization was injected.
- Mapping was checked against the pinned 2.1.4 Promise plugin permission API and Host implementation at commit `68bc26b7da1990ce10ffecfbc1e09eb13aa5d824`. Independent final review found no blocker.
- The consumer probe uses a fake execution runtime and no physical Writers or model. It proves policy assertion delivery, not a fresh interactive permission prompt. Its Node 24.20.0 run emitted an upstream transitive TUI Node 26.4.0+ engine warning.
