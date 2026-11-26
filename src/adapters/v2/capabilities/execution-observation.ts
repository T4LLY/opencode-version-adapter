import { CAPABILITIES } from "../../../contract/capabilities.js";
import { reportDiagnostic, type DiagnosticReporter } from "../../../contract/diagnostics.js";
import { InvalidHostContextError } from "../../../contract/errors.js";
import type { ExecutionObservation, ExecutionObserver, ObservationLocation } from "../../../contract/execution-observation.js";
import type { V2CapabilityAdapter } from "../adapter.js";
import { isRecord, requiredString } from "../host-data.js";

interface Registration { dispose(): Promise<void> }
interface HookDomain { hook(name: string, callback: (event: unknown) => void): Promise<Registration> }

export function readObservationLocation(context: unknown): ObservationLocation {
  const location = isRecord(context) && isRecord(context.location) ? context.location : undefined;
  const project = location && isRecord(location.project) ? location.project : undefined;
  if (!location || !project) throw new InvalidHostContextError("V2 observation location unavailable");
  return Object.freeze({
    directory: requiredString(location.directory, "Invalid location directory"),
    projectDirectory: requiredString(project.directory, "Invalid project directory"),
    projectID: requiredString(project.id, "Invalid project identity"),
    ...(typeof location.workspaceID === "string" ? { workspaceID: location.workspaceID } : {}),
  });
}

function domain(context: unknown, key: string): HookDomain {
  const value = isRecord(context) ? context[key] : undefined;
  if (!isRecord(value) || typeof value.hook !== "function") {
    throw new InvalidHostContextError(`V2 ${key}.hook unavailable for observation`);
  }
  return value as unknown as HookDomain;
}

function map(name: string, value: unknown): ExecutionObservation {
  if (!isRecord(value)) throw new TypeError("Invalid observation event");
  const sessionID = requiredString(value.sessionID, "Missing session identity");
  if (name === "experimental.idle") return { kind: "idle", sessionID, background: value.background };
  if (name === "experimental.model.resolve") return { kind: "model.resolve", sessionID, agent: requiredString(value.agent, "Missing agent identity"), requestKind: value.kind, model: value.model };
  const messageID = requiredString(value.messageID, "Missing message identity");
  if (name === "prompt") return { kind: "prompt", sessionID, messageID, prompt: value.prompt, delivery: value.delivery };
  const base = {
    sessionID, messageID, callID: requiredString(value.id, "Missing call identity"),
    tool: requiredString(value.tool, "Missing tool identity"),
    agent: requiredString(value.agent, "Missing agent identity"),
    ...(typeof value.codemode === "boolean" ? { codemode: value.codemode } : {}), input: value.input,
  };
  if (name === "execute.before") return { ...base, kind: "tool.before" };
  if (value.status === "completed") return { ...base, kind: "tool.completed", result: value.result };
  if (value.status === "error") return { ...base, kind: "tool.error", error: value.error instanceof Error ? { ...Object.fromEntries(Object.entries(value.error)), name: value.error.name, message: value.error.message } : value.error };
  throw new TypeError("Invalid tool observation status");
}

export function createV2ExecutionObservationCapability(observer: ExecutionObserver): V2CapabilityAdapter<unknown> {
  return {
    capability: CAPABILITIES.executionObservation,
    async install(context, diagnostics?: DiagnosticReporter) {
      readObservationLocation(context);
      const session = domain(context, "session"), tool = domain(context, "tool");
      const registrations: Registration[] = [];
      let active = true;
      const warn = () => { void reportDiagnostic(diagnostics, { severity: "warning", code: "execution-observer-failed", message: "Execution observation failed", capability: CAPABILITIES.executionObservation }); };
      async function cleanup() {
        active = false;
        const errors: unknown[] = [];
        while (registrations.length) {
          try { await registrations.pop()!.dispose(); } catch (error) { errors.push(error); }
        }
        if (errors.length) throw new AggregateError(errors, "Observation cleanup failed");
      }
      try {
        for (const [host, name] of [[session, "prompt"], [session, "experimental.idle"], [session, "experimental.model.resolve"], [tool, "execute.before"], [tool, "execute.after"]] as const) {
          const registration = await host.hook(name, event => {
            if (!active) return;
            try {
              // Return immediately even if a JS consumer supplies an async function.
              const result = observer(structuredClone(map(name, event)));
              void Promise.resolve(result).catch(warn);
            } catch { warn(); }
          });
          if (!registration || typeof registration.dispose !== "function") throw new InvalidHostContextError("Observation hook is not disposable");
          registrations.push(registration);
        }
      } catch (error) {
        try { await cleanup(); } catch (rollback) { throw new AggregateError([error, rollback], "Observation setup rollback failed"); }
        throw error;
      }
      return cleanup;
    },
  };
}
