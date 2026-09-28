import { CAPABILITIES } from "../../../contract/capabilities.js";
import { InvalidHostContextError } from "../../../contract/errors.js";
import {
  SESSION_NOTIFICATION_BUSY_STEER,
  type SessionNotificationDelivery,
  type SessionNotificationInput,
} from "../../../contract/session-notification-delivery.js";
import type { V2CapabilityAdapter } from "../adapter.js";

export interface V2SessionNotificationContext {
  readonly session?: {
    synthetic?(input: {
      readonly sessionID: string;
      readonly text: string;
      readonly delivery: "steer" | "queue";
      readonly resume: true;
    }): Promise<unknown>;
  };
}

function synthetic(context: V2SessionNotificationContext) {
  const session = context.session;
  if (session === undefined || typeof session.synthetic !== "function") {
    throw new InvalidHostContextError(
      "OpenCode v2 session.synthetic is unavailable for Session notification delivery",
    );
  }
  return session.synthetic.bind(session);
}

function validateInput(input: SessionNotificationInput): void {
  if (typeof input.sessionID !== "string" || input.sessionID.trim() === "") {
    throw new TypeError("Session notification Session id must be a non-empty string");
  }
  if (typeof input.text !== "string" || input.text.trim() === "") {
    throw new TypeError("Session notification text must be a non-empty string");
  }
}

/** Map notification delivery onto v2's durable Session inbox. */
export function createV2SessionNotificationDelivery(
  context: V2SessionNotificationContext,
): SessionNotificationDelivery {
  const deliver = synthetic(context);
  const submit = async (
    input: SessionNotificationInput,
    delivery: "steer" | "queue",
  ): Promise<void> => {
    validateInput(input);
    await deliver({
      sessionID: input.sessionID,
      text: input.text,
      delivery,
      resume: true,
    });
  };

  return Object.freeze({
    busySteer: SESSION_NOTIFICATION_BUSY_STEER.guaranteed,
    steer(input: SessionNotificationInput) {
      return submit(input, "steer");
    },
    queue(input: SessionNotificationInput) {
      return submit(input, "queue");
    },
  });
}

/** Validate the generation-local Session API before the capability commits. */
export function createV2SessionNotificationDeliveryCapability(): V2CapabilityAdapter<V2SessionNotificationContext> {
  return {
    capability: CAPABILITIES.sessionNotificationDelivery,
    install(context) {
      createV2SessionNotificationDelivery(context);
    },
  };
}
