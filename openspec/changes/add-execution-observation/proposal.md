# Execution observation

## Why
A development-history consumer needs passive prompt, idle, model-resolution and tool lifecycle observation, including internal Code Mode calls, without changing admission or success-only contracts.

## What Changes
- Add an opt-in execution-observation capability for V2.4.2; V1 remains unsupported.
- Expose location scope through the binding factory. No journal storage or consumer policy.

## Capabilities
- New: `execution-observation`
