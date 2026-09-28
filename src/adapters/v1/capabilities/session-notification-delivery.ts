import { CAPABILITIES } from "../../../contract/capabilities.js";
import { InvalidHostContextError } from "../../../contract/errors.js";
import {
  SESSION_NOTIFICATION_BUSY_STEER,
  type SessionNotificationDelivery,
  type SessionNotificationInput,
} from "../../../contract/session-notification-delivery.js";
import type { V1CapabilityAdapter } from "../adapter.js";
import { isRecord, unwrapV1ResponseData } from "../host-response.js";

export interface V1SessionNotificationContext {
  readonly client?: {
    readonly session?: {
      promptAsync?(options: {
        readonly path: { readonly id: string };
        readonly body: {
          readonly parts: readonly [{ readonly type: "text"; readonly text: string }];
        };
      }): Promise<unknown>;
    };
  };
}

function sessionPromptAsync(context: V1SessionNotificationContext) {
  const session = context.client?.session;
  if (!isRecord(session)) {
    throw new InvalidHostContextError(
      "OpenCode v1 Session notification delivery requires PluginInput.client.session",
    );
  }
  const promptAsync = Reflect.get(session, "promptAsync");
  if (typeof promptAsync !== "function") {
    throw new InvalidHostContextError(
      "OpenCode v1 SDK client does not expose session.promptAsync",
    );
  }
  return (options: {
    readonly path: { readonly id: string };
    readonly body: {
      readonly parts: readonly [{ readonly type: "text"; readonly text: string }];
    };
  }) => Reflect.apply(promptAsync, session, [options]) as Promise<unknown>;
}

function validateInput(input: SessionNotificationInput): void {
  if (typeof input.sessionID !== "string" || input.sessionID.trim() === "") {
    throw new TypeError("Session notification Session id must be a non-empty string");
  }
  if (typeof input.text !== "string" || input.text.trim() === "") {
    throw new TypeError("Session notification text must be a non-empty string");
  }
}

/**
 * Map notification steering onto v1 `session.promptAsync`.
 *
 * The pinned v1 host can wake an idle Session, but a notification arriving
 * while the Session is already busy is subject to the upstream promptAsync
 * wake race. The controller exposes that limitation through `busySteer` and
 * intentionally does not fabricate queue semantics.
 */
export function createV1SessionNotificationDelivery(
  context: V1SessionNotificationContext,
): SessionNotificationDelivery {
  const promptAsync = sessionPromptAsync(context);
  return Object.freeze({
    busySteer: SESSION_NOTIFICATION_BUSY_STEER.bestEffort,
    async steer(input: SessionNotificationInput): Promise<void> {
      validateInput(input);
      unwrapV1ResponseData(
        await promptAsync({
          path: { id: input.sessionID },
          body: { parts: [{ type: "text", text: input.text }] },
        }),
        "OpenCode v1 Session notification delivery failed",
      );
    },
  });
}

/** Validate the generation-local Session API before the capability commits. */
export function createV1SessionNotificationDeliveryCapability(): V1CapabilityAdapter<V1SessionNotificationContext> {
  return {
    capability: CAPABILITIES.sessionNotificationDelivery,
    install(context) {
      createV1SessionNotificationDelivery(context);
    },
  };
}
