import {
  createV2WorktreeRegistrationCapability,
} from "../../src/adapters/v2/capabilities/worktree-registration.js";
import { InvalidHostContextError } from "../../src/contract/errors.js";
import type { WorktreeOperationContext } from "../../src/contract/worktree-registration.js";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main(): Promise<void> {
  const events: string[] = [];
  const signals: AbortSignal[] = [];
  let native:
    | {
        id: string;
        create(
          input: { sourceDirectory: string; directory: string; branch?: string },
          context: WorktreeOperationContext,
        ): Promise<{ directory: string }>;
        remove(
          input: { directory: string; force: boolean },
          context: WorktreeOperationContext,
        ): Promise<void>;
        list(
          sourceDirectory: string,
          context: WorktreeOperationContext,
        ): Promise<readonly { directory: string; type: "root" | "worktree" }[]>;
      }
    | undefined;

  const capability = createV2WorktreeRegistrationCapability({
    strategy: {
      id: "demand-runtime",
      async create(input, context) {
        events.push(`create:${input.sourceDirectory}:${input.suggestedDirectory}:${input.branch}`);
        signals.push(context.signal);
        return { directory: "C:/demand/actual" };
      },
      async remove(input, context) {
        events.push(`remove:${input.directory}:${input.force}`);
        signals.push(context.signal);
      },
      async list(sourceDirectory, context) {
        events.push(`list:${sourceDirectory}`);
        signals.push(context.signal);
        return [
          { directory: sourceDirectory, type: "root" },
          { directory: "C:/demand/actual", type: "worktree" },
        ];
      },
    },
  });

  let disposed = 0;
  const cleanup = await capability.install({
    worktree: {
      async transform(callback) {
        callback({
          add(definition) {
            native = definition;
          },
        });
        return {
          async dispose() {
            disposed += 1;
          },
        };
      },
    },
  });

  assert(native !== undefined, "v2 Worktree registration must add one strategy");
  assert(native.id === "demand-runtime", "v2 Worktree strategy id must be preserved");
  const controller = new AbortController();
  const created = await native.create(
    {
      sourceDirectory: "C:/repo",
      directory: "C:/suggested/task",
      branch: "feature/task",
    },
    { signal: controller.signal },
  );
  assert(
    created.directory === "C:/demand/actual",
    "v2 Worktree registration must return the consumer-selected actual directory",
  );
  await native.remove(
    { directory: "C:/demand/actual", force: true },
    { signal: controller.signal },
  );
  const listed = await native.list("C:/repo", { signal: controller.signal });
  assert(listed.length === 2, "v2 Worktree list must preserve consumer inventory");
  assert(
    events[0] === "create:C:/repo:C:/suggested/task:feature/task",
    "v2 Worktree create must normalize the host suggested directory without leaking native naming",
  );
  assert(signals.every((signal) => signal === controller.signal), "v2 Worktree operations must preserve host cancellation signals");

  await cleanup?.();
  assert(disposed === 1, "v2 Worktree registration cleanup must dispose its transform");

  let invalidHost = false;
  try {
    await capability.install({});
  } catch (error) {
    invalidHost = error instanceof InvalidHostContextError;
  }
  assert(invalidHost, "v2 Worktree registration must fail closed without worktree.transform");
}

void main();
