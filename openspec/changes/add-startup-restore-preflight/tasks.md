# Tasks

- [x] Export generation-independent external startup preflight orchestration.
- [x] Refuse running/unknown Host and unknown interrupted Session status before launch.
- [x] Validate durable Demand identities and exact saved Host/WASIX records.
- [x] Provide `opencode-preflight` wrapper and explicit restore-only / allow-resume modes.
- [x] Add offline unit and CLI process-level regression tests.
- [ ] Integrate a trusted source for offline OpenCode V2 Worktree inventory and interrupted Sessions.
- [ ] Verify all processes use the same exclusive startup lock and Host launch path.
- [ ] Verify actual Windows/Linux Host startup and WASIX post-start reconciliation.
- [x] Add read-only V2 saved Worktree and globally suspended Session inspection.
- [x] Refuse missing, conflicting and unsupported offline Host database schemas.
- [x] Test suspended Sessions from other projects and end-to-end preflight admission.
- [ ] Verify the exact Host DB schema on the supported installed OpenCode V2 executable(s).

- [x] Compose real Demand strategy preparation, persisted WASIX v1 metadata, and stopped-Host V2 SQLite readers.
- [ ] Wire the production startup launcher, OS-level Host exclusion and post-start WASIX Session admission; prove Windows/Linux restart and crash E2E.

- [x] Provide a cross-process local SQLite startup gate with explicit creation and process-crash release.
- [x] Integrate an opt-in `--lock-db` CLI path while preserving composition-level guards.
- [ ] Confirm every production OpenCode entrypoint uses the same gate and verify Writer lifetime handoff.
