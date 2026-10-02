import {
  createV2LocationSessionCreationCapability,
  createV2LocationSessionCreator,
} from "../../src/adapters/v2/capabilities/location-session-creation.js";
import { InvalidHostContextError } from "../../src/contract/errors.js";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main(): Promise<void> {
  const calls: unknown[] = [];
  const creator = createV2LocationSessionCreator({
    session: {
      async create(input) {
        calls.push(input);
        return {
          id: "session-v2",
          location: {
            directory: "C:/demand/workspace",
            workspaceID: "worktree-v2",
          },
        };
      },
    },
  });

  const created = await creator.create({
    directory: "C:/demand/workspace",
    title: "Demand fork",
  });
  assert(created.id === "session-v2", "v2 location Session id must be preserved");
  assert(
    created.directory === "C:/demand/workspace",
    "v2 location Session directory must come from the host response",
  );
  assert(
    created.workspaceId === "worktree-v2",
    "v2 location Session workspace identity must be preserved when present",
  );
  assert(calls.length === 1, "v2 location Session creation must issue one host request");
  const call = calls[0] as {
    location: { directory: string };
    title?: string;
  };
  assert(
    call.location.directory === "C:/demand/workspace",
    "v2 location Session creation must route by directory",
  );
  assert(call.title === "Demand fork", "v2 location Session title must be preserved");

  let childRejected = false;
  try {
    await createV2LocationSessionCreator({
      session: {
        async create() {
          return {
            id: "child",
            parentID: "parent",
            location: { directory: "C:/demand/workspace" },
          };
        },
      },
    }).create({ directory: "C:/demand/workspace" });
  } catch (error) {
    childRejected = error instanceof TypeError;
  }
  assert(childRejected, "location Session creation must reject child Sessions");

  let blankRejected = false;
  try {
    await creator.create({ directory: "   " });
  } catch (error) {
    blankRejected = error instanceof TypeError;
  }
  assert(blankRejected, "location Session creation must reject blank directories");

  let invalidHost = false;
  try {
    await createV2LocationSessionCreationCapability().install({});
  } catch (error) {
    invalidHost = error instanceof InvalidHostContextError;
  }
  assert(invalidHost, "v2 location Session capability must fail closed without session.create");
}

void main();
