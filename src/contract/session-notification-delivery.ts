export const SESSION_NOTIFICATION_BUSY_STEER = Object.freeze({
  guaranteed: "guaranteed",
  bestEffort: "best-effort",
} as const);

export type SessionNotificationBusySteer =
  (typeof SESSION_NOTIFICATION_BUSY_STEER)[keyof typeof SESSION_NOTIFICATION_BUSY_STEER];

export interface SessionNotificationInput {
  readonly sessionID: string;
  readonly text: string;
}

/**
 * Generation-independent model-visible Session notification delivery.
 *
 * `steer()` requests prompt handling as soon as the host can resume the target
 * Session. `busySteer` makes the one known v1 timing limitation explicit rather
 * than pretending it has v2's durable inbox guarantee. `queue` is optional
 * because the pinned v1 host has no equivalent queue admission primitive.
 */
export interface SessionNotificationDelivery {
  readonly busySteer: SessionNotificationBusySteer;
  steer(input: SessionNotificationInput): Promise<void>;
  readonly queue?: (input: SessionNotificationInput) => Promise<void>;
}
