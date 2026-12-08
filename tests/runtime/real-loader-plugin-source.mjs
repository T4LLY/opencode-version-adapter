import { join } from "node:path";
import { pathToFileURL } from "node:url";

export function createPluginSource(repoRoot, markerEnv, probeErrorPrefix, capabilitySurface, toolSchemaSurface) {
  const packageUrl = pathToFileURL(join(repoRoot, "dist", "index.js")).href;

  return `import { appendFile } from "node:fs/promises";
import { CAPABILITIES, createOpenCodeServerPlugin } from ${JSON.stringify(packageUrl)};

const marker = process.env.${markerEnv};
if (!marker) {
  throw new Error("${markerEnv} is required");
}

const PROBE_AGENT_ID = "opencode-version-adapter-runtime-probe";
const PROBE_DESCRIPTION = "opencode-version-adapter runtime probe";
const PROBE_PERMISSION_ACTION = "opencode-version-adapter.runtime-probe";
const PROBE_PERMISSION_RESOURCE = "runtime-probe";
const PROBE_ERROR_PREFIX = ${JSON.stringify(probeErrorPrefix)};
const PROBE_TOOL_ID = "ova_schema_probe";
let toolExecutionContext;

const schemaProbe = {
  [PROBE_TOOL_ID]: {
    description: "Verify V2 custom tool schema with the real host",
    args: {
      command: { type: "string", minLength: 1, maxLength: 8, description: "Short input" },
      count: { type: "number", integer: true, minimum: 1, maximum: 5, optional: true },
      quiet: { type: "boolean", optional: true },
    },
    async execute(args, context) {
      toolExecutionContext = context;
      return { output: String(args.command), metadata: { probe: true } };
    },
  },
};

// V2.0.3 exposes ToolEditor.list() but not ToolDomain.list(). A read-only
// transform inspects the effective catalog without adding or removing tools.
// Newer V2 hosts expose tool.list() directly.
async function readHostTools(context) {
  if (typeof context.tool.list === "function") return context.tool.list();
  if (typeof context.tool.transform !== "function") {
    fail("host exposes neither tool.list() nor tool.transform()");
  }

  let observed;
  const registration = await context.tool.transform((editor) => {
    if (typeof editor.list !== "function") fail("host ToolEditor.list() is unavailable");
    observed = [...editor.list()];
  });
  try {
    if (!Array.isArray(observed)) fail("read-only Tool transform did not expose registered tools");
    return observed;
  } finally {
    await registration.dispose();
  }
}

async function assertToolSchema(context) {
  const items = await readHostTools(context);
  const probe = items.find((tool) => tool.id === PROBE_TOOL_ID);
  if (!probe) fail("host tool catalog did not include the OVA custom tool");
  const standard = probe.input?.["~standard"];
  const validate = standard?.validate;
  if (typeof validate !== "function") fail("registered input is not a Standard Schema");

  const accepted = [
    { command: "hello" },
    { command: "hello", count: 5, quiet: false },
  ];
  const rejected = [
    {},
    { command: "" },
    { command: "123456789" },
    { command: "hello", count: 1.5 },
    { command: "hello", count: 0 },
    { command: "hello", count: 6 },
    { command: "hello", quiet: "false" },
  ];
  for (const value of accepted) {
    const result = await standard.validate(value);
    if (result.issues?.length) fail("host Standard Schema rejected a valid probe argument: " + JSON.stringify(value));
  }
  for (const value of rejected) {
    const result = await standard.validate(value);
    if (!result.issues?.length) fail("host Standard Schema accepted an invalid probe argument: " + JSON.stringify(value));
  }

  // Direct invocation checks the registered OVA callback; unlike a real Session
  // invocation, it does NOT establish model-facing JSON Schema conversion.
  const result = await probe.execute(
    { command: "hello" },
    { sessionID: "schema-smoke-session", messageID: "schema-smoke-message", agent: "build", id: "schema-smoke-call" },
  );
  if (result.content !== "hello" || result.metadata?.probe !== true) fail("OVA custom tool output did not survive host registration");
  if (toolExecutionContext?.sessionID !== "schema-smoke-session") fail("OVA custom tool execution context was not forwarded");
}


async function record(surface) {
  await appendFile(marker, surface + "\\n", "utf8");
}

function fail(message) {
  throw new Error(message);
}

function summarizeAgentListResult(value) {
  if (Array.isArray(value)) {
    return "type=array isArray=true length=" + String(value.length);
  }

  if (value === null) {
    return "type=null isArray=false";
  }

  const type = typeof value;
  if (type !== "object") {
    return "type=" + type + " isArray=false";
  }

  const keys = Object.keys(value).sort();
  const data = "data" in value ? value.data : undefined;
  const dataType = data === null ? "null" : typeof data;
  const dataIsArray = Array.isArray(data);
  const dataLength = dataIsArray ? data.length : undefined;
  return [
    "type=object",
    "isArray=false",
    "keys=" + (keys.join(",") || "<none>"),
    "dataType=" + dataType,
    "dataIsArray=" + String(dataIsArray),
    dataLength === undefined ? undefined : "dataLength=" + String(dataLength),
  ]
    .filter(Boolean)
    .join(" ");
}

function formatProbeError(error, seen = new Set(), depth = 0) {
  if (depth >= 8) return "<cause-depth-limit>";
  if (error === null || typeof error !== "object") return String(error);
  if (seen.has(error)) return "<circular-cause>";
  seen.add(error);

  if (error instanceof Error) {
    const category =
      typeof error.category === "string" ? "[" + error.category + "]" : "";
    const head = error.name + category + ": " + error.message;
    if (!("cause" in error) || error.cause === undefined) return head;
    return head + " <- " + formatProbeError(error.cause, seen, depth + 1);
  }

  if ("setupError" in error || "rollbackError" in error) {
    const parts = [];
    if ("setupError" in error) {
      parts.push(
        "setup=" + formatProbeError(error.setupError, seen, depth + 1),
      );
    }
    if ("rollbackError" in error) {
      parts.push(
        "rollback=" + formatProbeError(error.rollbackError, seen, depth + 1),
      );
    }
    return "{" + parts.join(", ") + "}";
  }

  try {
    return JSON.stringify(error);
  } catch {
    return Object.prototype.toString.call(error);
  }
}

function nativeContextCandidate(generation, expectedContext, expectedOptions) {
  let called = false;
  const candidate = createOpenCodeServerPlugin({
    id: "opencode-version-adapter-real-loader-smoke",
    requiredCapabilities: [CAPABILITIES.serverLifecycle],
    nativeContext: true,
    createBindings({ native, options }) {
      if (native.generation !== generation || native.context !== expectedContext) {
        fail("native binding context did not preserve the loader generation or object identity");
      }
      if (options !== expectedOptions) fail("native binding context changed host options");
      if (generation === "v1" && !native.context.client) fail("native V1 client is absent");
      if (generation === "v2" && typeof native.context.tool?.transform !== "function") {
        fail("native V2 tool domain is absent");
      }
      called = true;
      return {};
    },
  });
  return {
    candidate,
    assertCalled() { if (!called) fail("native binding factory was not invoked"); },
  };
}

const v2CapabilityCandidate = createOpenCodeServerPlugin({
  id: "opencode-version-adapter-v2-capability-probe",
  requiredCapabilities: [
    CAPABILITIES.agentPermissionRules,
    CAPABILITIES.agentRegistration,
    CAPABILITIES.customToolRegistration,
  ],
  bindings: {
    customToolRegistration: schemaProbe,
    agentRegistration({ existingAgentIDs }) {
      if (existingAgentIDs.includes(PROBE_AGENT_ID)) {
        fail("probe Agent already exists before registration");
      }

      return {
        [PROBE_AGENT_ID]: {
          description: PROBE_DESCRIPTION,
          mode: "subagent",
          hidden: true,
        },
      };
    },
    agentPermissionRules() {
      return {
        [PROBE_AGENT_ID]: [
          {
            permission: PROBE_PERMISSION_ACTION,
            rules: [
              {
                pattern: PROBE_PERMISSION_RESOURCE,
                action: "deny",
              },
            ],
          },
        ],
      };
    },
  },
});

const v2NamespaceCandidate = createOpenCodeServerPlugin({
  id: "opencode-version-adapter-v2-namespace-probe",
  requiredCapabilities: [CAPABILITIES.customToolRegistration],
  v2ToolNamespace: { name: "ova", description: "OVA namespace probe" },
  bindings: {
    customToolRegistration: {
      named: { description: "namespace tool", args: {}, execute: () => "named" },
    },
  },
});

function agentListData(result) {
  if (result === null || typeof result !== "object" || !Array.isArray(result.data)) {
    fail("agent.list() did not return the expected { data: Agent[] } envelope");
  }
  return result.data;
}

function assertInstalled(agents) {
  const probe = agents.find((agent) => agent.id === PROBE_AGENT_ID);
  if (probe === undefined) fail("registered probe Agent is not visible from agent.list()");
  if (probe.description !== PROBE_DESCRIPTION) fail("probe Agent description was not applied");
  if (probe.mode !== "subagent") fail("probe Agent mode was not applied");
  if (probe.hidden !== true) fail("probe Agent hidden flag was not applied");

  const permission = probe.permissions.find(
    (rule) =>
      rule.action === PROBE_PERMISSION_ACTION &&
      rule.resource === PROBE_PERMISSION_RESOURCE &&
      rule.effect === "deny",
  );
  if (permission === undefined) fail("probe Agent permission rule was not applied");
}

function assertDisposed(agents) {
  if (agents.some((agent) => agent.id === PROBE_AGENT_ID)) {
    fail("probe Agent remains visible after adapter cleanup");
  }
}

export default {
  id: v2CapabilityCandidate.id,
  async server(input, options) {
    const probe = nativeContextCandidate("v1", input, options);
    const hooks = await probe.candidate.server(input, options);
    probe.assertCalled();
    await record("server");
    return hooks;
  },
  async setup(context) {
    let cleanup;
    let namespaceCleanup;
    let disposed = false;
    let agentListShape = "not-observed";
    let stage = "native context probe";
    try {
      const probe = nativeContextCandidate("v2", context, context.options);
      const nativeCleanup = await probe.candidate.setup(context);
      try { probe.assertCalled(); } finally { await nativeCleanup?.(); }

      stage = "agent.list shape probe";
      agentListShape = summarizeAgentListResult(await context.agent.list());

      stage = "adapter setup";
      if ((await readHostTools(context)).some((tool) => tool.id === PROBE_TOOL_ID)) {
        fail("schema probe tool already exists before registration");
      }
      cleanup = await v2CapabilityCandidate.setup(context);

      stage = "real-host tool registration and input validation";
      await assertToolSchema(context);

      stage = "installed-state assertion";
      assertInstalled(agentListData(await context.agent.list()));

      stage = "adapter cleanup";
      if (cleanup !== undefined) {
        await cleanup();
        disposed = true;
      }

      stage = "disposed-state assertion";
      assertDisposed(agentListData(await context.agent.list()));
      if ((await readHostTools(context)).some((tool) => tool.id === PROBE_TOOL_ID)) {
        fail("schema probe tool remained registered after disposal");
      }

      stage = "namespaced v2 tool registration";
      if ((await readHostTools(context)).some((tool) => tool.id === "ova_named")) {
        fail("namespaced probe already exists before registration");
      }
      namespaceCleanup = await v2NamespaceCandidate.setup(context);
      const registeredNamespace = (await readHostTools(context)).find((tool) => tool.id === "ova_named");
      if (!registeredNamespace || registeredNamespace.name !== "named") {
        fail("native v2 namespace did not produce the expected effective tool name");
      }
      if (registeredNamespace.options?.namespace !== "ova" || registeredNamespace.options?.codemode !== false) {
        fail("native v2 namespace options did not preserve direct-tool visibility");
      }
      await namespaceCleanup?.();
      namespaceCleanup = undefined;
      if ((await readHostTools(context)).some((tool) => tool.id === "ova_named")) {
        fail("namespaced tool remained registered after disposal");
      }

      await record(${JSON.stringify(toolSchemaSurface)});
      await record(${JSON.stringify(capabilitySurface)});
      await record("setup");
    } catch (error) {
      if (namespaceCleanup !== undefined) {
        try { await namespaceCleanup(); } catch { /* Preserve original error. */ }
      }
      if (!disposed && cleanup !== undefined) {
        try {
          await cleanup();
        } catch {
          // Preserve the original probe failure; cleanup behavior is asserted separately.
        }
      }
      const message =
        stage +
        ": " +
        formatProbeError(error) +
        " | agent.list=" +
        agentListShape;
      await record(PROBE_ERROR_PREFIX + message.replace(/[\\r\\n]+/gu, " "));
      throw error;
    }
  },
};
`;
}
