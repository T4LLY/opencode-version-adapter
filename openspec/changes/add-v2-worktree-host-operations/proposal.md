# Proposal: Expose V2 Worktree Host Operations

## Why

WASIX needs to create OpenCode-owned Worktrees from a current Worktree for `workspace_fork`, then confirm their recorded host owner. Registering a `WorktreeStrategy` alone does not initiate a host-owned Worktree creation or expose its inventory.

## What Changes

- Add the V2-only `worktree-operations` host controller for `create/list/refresh/remove`, requiring an explicit project identity.
- Expose the controller through existing `createBindings` preflight and mark it unsupported on V1.
- Keep snapshot fork, naming, authority, adoption, persistence, and rollback outside OVA.

## Impact

New optional capability; no change for consumers that do not require it. WASIX and Demand need separate changes and real-host validation before the integrated lifecycle can be called supported.
