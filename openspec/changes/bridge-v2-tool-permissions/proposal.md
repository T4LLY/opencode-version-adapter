# Bridge V2 tool permissions

## Why

V2 tool execution has no per-call permission method, but the supported plugin context exposes a permission assertion API. Custom tools currently lose that channel and fail closed even when the Host provides it.

## What Changes

- Capture the plugin-level permission assertion when registering V2 custom tools and expose it through the existing normalized requestPermission callback.
- Translate session, agent, permission, patterns, save patterns, and metadata without inventing a one-shot approval guarantee.
- Preserve absent-channel behavior and propagate rejection/error information, distinguishing known permission denial from other failures.
- Exercise the actual registered tool rather than directly invoking only the consumer definition.

## Impact

No new shared permission engine or dependency is introduced. V1 behavior remains unchanged. This supersedes the earlier V2 custom-tool scenario that always omitted the normalized permission channel: it is now present when the native plugin assertion API exists.
