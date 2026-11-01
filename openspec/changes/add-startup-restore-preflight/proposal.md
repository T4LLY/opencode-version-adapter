# Startup Restore Preflight (no OpenCode modifications)

> **Superseded (OVA 0.5.0):** startup admission, the launch gate and their CLIs moved to the consumer's integration layer (`demand-runtime/opencode`). OVA keeps only the version-aware offline Host readers (`createOpenCodeV2OfflineReaders`). Kept for history only.

OpenCode V2 may resume interrupted Sessions before a plugin `setup()` hook can
establish a Demand Writer. Native Worktree inventory is not a physical mount
and normal Worktree APIs may require an already running Host. OVA therefore
provides an **external, opt-in pre-start** admission boundary.

The new OVA library plus CLI deliberately depend on trusted offline providers
owned by the integrating application; they do not claim to discover a reliable
pre-start interrupted Session reader or Host Worktree database layout from an
unstable upstream implementation. With no such provider, startup is BLOCKED.

No native OpenCode V1/V2 binary, built-in database or auto-resume behavior is
modified. The OVA library contains no persistent workspace policy and does
not import Demand or WASIX directly.
