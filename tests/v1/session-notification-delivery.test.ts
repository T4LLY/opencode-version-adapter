import {
  createV1SessionNotificationDelivery,
  createV1SessionNotificationDeliveryCapability,
} from "../../src/adapters/v1/capabilities/session-notification-delivery.js";
import { SESSION_NOTIFICATION_BUSY_STEER } from "../../src/contract/session-notification-delivery.js";
import { InvalidHostContextError } from "../../src/contract/errors.js";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main(): Promise<void> {
  const calls: unknown[] = [];
  const delivery = createV1SessionNotificationDelivery({
    client: {
      session: {
        async promptAsync(input) {
          calls.push(input);
          return { data: undefined };
        },
      },
    },
  });

  assert(
    delivery.busySteer === SESSION_NOTIFICATION_BUSY_STEER.bestEffort,
    "v1 busy steer must expose the known promptAsync limitation",
  );
  assert(delivery.queue === undefined, "v1 must not fabricate queue semantics");

  await delivery.steer({ sessionID: "session-1", text: "job complete" });
  assert(calls.length === 1, "v1 steer must issue one promptAsync request");
  const call = calls[0] as {
    path?: { id?: string };
    body?: { parts?: Array<{ type?: string; text?: string }> };
  };
  assert(call.path?.id === "session-1", "v1 promptAsync must target the requested Session");
  assert(call.body?.parts?.[0]?.type === "text", "v1 notification must use a text part");
  assert(call.body?.parts?.[0]?.text === "job complete", "v1 notification text must be preserved");

  let invalidInput = false;
  try {
    await delivery.steer({ sessionID: "", text: "job complete" });
  } catch (error) {
    invalidInput = error instanceof TypeError;
  }
  assert(invalidInput, "v1 delivery must reject an empty Session id");

  let invalidHost = false;
  try {
    await createV1SessionNotificationDeliveryCapability().install({});
  } catch (error) {
    invalidHost = error instanceof InvalidHostContextError;
  }
  assert(invalidHost, "v1 capability must fail closed when promptAsync is unavailable");
}

void main();
