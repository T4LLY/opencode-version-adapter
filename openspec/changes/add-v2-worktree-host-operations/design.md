# Design

The server plugin's `setup()` creates a Worktree host controller only if `worktree-operations` is required. Validate the four host methods before invoking the consumer binding factory. The controller uses the explicitly supplied `projectId` mapped to the native v2 `projectID` and preserves optional `name/from/branch/directory` on create.

Return only the host-confirmed directory from create. For list, preserve `directory` and the recorded `strategy` owner; unlike refresh, list is saved inventory and cannot prove a physical mount is ready. Do not infer ownership from the path or auto-select a strategy. Remove always requires explicit `force` and delegates the host's own checks. Native errors propagate. Lack of host operations fails closed; V1 is unsupported.

OVA does not create or adopt Demand bindings, choose fork names or sources, perform checkpoint/restore, or delete resources outside host operations. WASIX will subsequently use the controller in its authorized fork lifecycle; that integration is not part of this change.
