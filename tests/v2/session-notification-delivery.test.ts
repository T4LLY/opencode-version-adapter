import {
  createV2SessionNotificationDelivery,
  createV2SessionNotificationDeliveryCapability,
} from "../../src/adapters/v2/capabilities/session-notification-delivery.js";
import { SESSION_NOTIFICATION_BUSY_STEER } from "../../src/contract/session-notification-delivery.js";
import { InvalidHostContextError } from "../../src/contract/errors.js";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main(): Promise<void> {
  const calls: Array<{
    sessionID: string;
    text: string;
    delivery: "steer" | "queue";
    resume: true;
  }> = [];
  const delivery = createV2SessionNotificationDelivery({
    session: {
      async synthetic(input) {
        calls.push(input);
      },
    },
  });

  assert(
    delivery.busySteer === SESSION_NOTIFICATION_BUSY_STEER.guaranteed,
    "v2 busy steer must expose native durable inbox semantics",
  );
  assert(delivery.queue !== undefined, "v2 must expose native queue delivery");

  await delivery.steer({ sessionID: "session-1", text: "steer" });
  await delivery.queue?.({ sessionID: "session-1", text: "queue" });
  assert(calls.length === 2, "v2 delivery must issue one synthetic request per notification");
  assert(calls[0]?.delivery === "steer" && calls[0]?.resume === true, "v2 steer must resume through the Session inbox");
  assert(calls[1]?.delivery === "queue" && calls[1]?.resume === true, "v2 queue must use native queue delivery");
  assert(calls[0]?.text === "steer" && calls[1]?.text === "queue", "v2 notification text must be preserved");

  let invalidInput = false;
  try {
    await delivery.steer({ sessionID: "session-1", text: "   " });
  } catch (error) {
    invalidInput = error instanceof TypeError;
  }
  assert(invalidInput, "v2 delivery must reject blank text");

  let invalidHost = false;
  try {
    await createV2SessionNotificationDeliveryCapability().install({});
  } catch (error) {
    invalidHost = error instanceof InvalidHostContextError;
  }
  assert(invalidHost, "v2 capability must fail closed when session.synthetic is unavailable");
}

void main();
