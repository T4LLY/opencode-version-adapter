# Design

`runStartupPreflight` executes under consumer-supplied `withExclusiveStartup`:

1. inspect Host stopped/exclusive and interrupted Session status using a trusted
   *offline* source;
2. strict mode refuses interrupted or unknown Sessions; explicit `allow-resume`
   permits **known** pending Sessions, never unknown; `restore-only` never starts Host;
3. call Demand-backed `restore` and require committed Checkpoints;
4. read persisted Host Worktree inventory offline and WASIX metadata offline;
5. exact-match recorded strategy / Worktree directory and ACTIVE staged isolates;
6. launch the Host **while retaining the startup guard**.

Provider failure is fatal; errors are surfaced without an automatic Worktree
import, refresh, adoption, deletion or Git fallback. The CLI uses spawn with
`shell:false`. The external module must be trusted and export a complete
`startupPreflight` object. No `.cmd` shell emulation is silently introduced.

This mechanism assumes all Host launchers are cooperative and that the offline
readers are reliable. The launcher cannot stop OpenCode launched independently
by a Desktop app or a different CLI. Even after offline validation, a running
Host still needs WASIX's post-start `reconcileOpenCodeV2RestoredWorktrees()`
under a real Session-startup barrier. Without a verified public offline Host
inventory reader or resumable Session inspection source, strict startup has no
safe automated success path, as intended.
