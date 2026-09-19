import { createV1SessionTopology } from "../../src/adapters/v1/capabilities/session-topology.js";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main(): Promise<void> {
  const requests: unknown[] = [];
  const topology = createV1SessionTopology({
    client: {
      session: {
        async get(input) {
          requests.push(input);
          return {
            data: {
              id: "session-child",
              parentID: "session-parent",
              directory: "/work",
              workspaceID: "workspace-1",
            },
          };
        },
        async children(input) {
          requests.push(input);
          return {
            data: [
              { id: "session-child-a", parentID: "session-parent" },
              { id: "session-child-b", parentID: "session-parent" },
            ],
          };
        },
      },
    },
  });

  const child = await topology.get("session-child");
  assert(child.parentID === "session-parent", "parent identity must be preserved");

  const children = await topology.children("session-parent");
  assert(children.length === 2, "all direct children must be returned");
  assert(children[0]?.id === "session-child-a", "child identity must be preserved");
  assert(
    children.every((item) => item.parentID === "session-parent"),
    "every returned child must belong to the requested parent",
  );
  let mismatch: unknown;
  const invalid = createV1SessionTopology({
    client: {
      session: {
        async get() {
          return { data: { id: "unused" } };
        },
        async children() {
          return { data: [{ id: "wrong-child", parentID: "another-parent" }] };
        },
      },
    },
  });
  try {
    await invalid.children("session-parent");
  } catch (error) {
    mismatch = error;
  }
  assert(mismatch instanceof TypeError, "mismatched child parent identity must fail closed");

  assert(
    JSON.stringify(requests) ===
      JSON.stringify([
        { path: { id: "session-child" } },
        { path: { id: "session-parent" } },
      ]),
    "native lookup shapes must be preserved",
  );
}

void main();
