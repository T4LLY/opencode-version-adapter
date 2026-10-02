import { CAPABILITIES } from "../../../contract/capabilities.js";
import { InvalidHostContextError } from "../../../contract/errors.js";
import type {
  LocationSessionCreateRequest,
  LocationSessionCreator,
  LocationSessionInfo,
} from "../../../contract/location-session-creation.js";
import type { V2CapabilityAdapter } from "../adapter.js";
import {
  isRecord,
  optionalNonEmptyString,
  requiredString,
} from "../host-data.js";

/** Narrow structural subset of the v2 Session domain required for location creation. */
export interface V2LocationSessionCreationContext {
  readonly session?: {
    create?(input: {
      readonly location: { readonly directory: string };
      readonly title?: string;
    }): Promise<unknown>;
  };
}

function sessionCreate(context: V2LocationSessionCreationContext) {
  const session = context.session;
  if (session === undefined || typeof session.create !== "function") {
    throw new InvalidHostContextError(
      "OpenCode v2 location Session creation requires context.session.create",
    );
  }
  return session.create.bind(session);
}

function toLocationSessionInfo(value: unknown): LocationSessionInfo {
  if (!isRecord(value)) {
    throw new TypeError("OpenCode v2 Session creation response is not an object");
  }
  if (value.parentID !== undefined && value.parentID !== null) {
    throw new TypeError("OpenCode v2 location Session creation returned a child Session");
  }
  if (!isRecord(value.location)) {
    throw new TypeError("OpenCode v2 Session creation response has no location");
  }

  const directory = requiredString(
    value.location.directory,
    "OpenCode v2 Session creation response has invalid location directory",
  );
  const workspaceId = optionalNonEmptyString(value.location.workspaceID);
  return Object.freeze({
    id: requiredString(
      value.id,
      "OpenCode v2 Session creation response has invalid id",
    ),
    directory,
    ...(workspaceId === undefined ? {} : { workspaceId }),
  });
}

/** Build the v2 controller that starts a parentless Session at one local directory. */
export function createV2LocationSessionCreator(
  context: V2LocationSessionCreationContext,
): LocationSessionCreator {
  const create = sessionCreate(context);
  return Object.freeze({
    async create(input: LocationSessionCreateRequest): Promise<LocationSessionInfo> {
      const directory = requiredString(
        input.directory,
        "Location Session directory must be a non-empty string",
      );
      if (input.title !== undefined && input.title.trim() === "") {
        throw new TypeError("Location Session title must be non-empty when provided");
      }
      return toLocationSessionInfo(
        await create({
          location: { directory },
          ...(input.title === undefined ? {} : { title: input.title }),
        }),
      );
    },
  });
}

/** Validate the generation-local Session API before the capability commits. */
export function createV2LocationSessionCreationCapability(): V2CapabilityAdapter<V2LocationSessionCreationContext> {
  return {
    capability: CAPABILITIES.locationSessionCreation,
    install(context) {
      createV2LocationSessionCreator(context);
    },
  };
}
