import { CAPABILITIES } from "../../../contract/capabilities.js";
import { InvalidHostContextError } from "../../../contract/errors.js";
import type { Cleanup } from "../../../contract/lifecycle.js";
import type {
  WorktreeListEntry,
  WorktreeRegistration,
} from "../../../contract/worktree-registration.js";
import type { V2CapabilityAdapter } from "../adapter.js";
import { requiredString } from "../host-data.js";

interface V2WorktreeDefinition {
  readonly id: string;
  create(
    input: {
      readonly sourceDirectory: string;
      readonly directory: string;
      readonly branch?: string;
    },
    context: { readonly signal: AbortSignal },
  ): Promise<{ readonly directory: string }>;
  remove(
    input: { readonly directory: string; readonly force: boolean },
    context: { readonly signal: AbortSignal },
  ): Promise<void>;
  list(
    sourceDirectory: string,
    context: { readonly signal: AbortSignal },
  ): Promise<readonly WorktreeListEntry[]>;
}

interface V2WorktreeEditor {
  add(definition: V2WorktreeDefinition): void;
}

interface V2WorktreeTransformRegistration {
  dispose(): Promise<void>;
}

export interface V2WorktreeRegistrationContext {
  readonly worktree?: {
    transform(
      callback: (editor: V2WorktreeEditor) => void,
    ): Promise<V2WorktreeTransformRegistration>;
  };
}

function worktreeTransform(context: V2WorktreeRegistrationContext) {
  const worktree = context.worktree;
  if (worktree === undefined || typeof worktree.transform !== "function") {
    throw new InvalidHostContextError(
      "OpenCode v2 Worktree registration requires context.worktree.transform",
    );
  }
  return worktree.transform.bind(worktree);
}

function validateRegistration(input: WorktreeRegistration): void {
  requiredString(input.strategy.id, "Worktree strategy id must be a non-empty string");
}

/** Register one consumer-owned local Worktree strategy through the v2 transform domain. */
export function createV2WorktreeRegistrationCapability(
  registration: WorktreeRegistration,
): V2CapabilityAdapter<V2WorktreeRegistrationContext> {
  validateRegistration(registration);
  return {
    capability: CAPABILITIES.worktreeRegistration,
    async install(context): Promise<Cleanup> {
      const transform = worktreeTransform(context);
      const nativeRegistration = await transform((editor) => {
        editor.add({
          id: registration.strategy.id,
          async create(input, operation) {
            const result = await registration.strategy.create(
              {
                sourceDirectory: input.sourceDirectory,
                suggestedDirectory: input.directory,
                ...(input.branch === undefined ? {} : { branch: input.branch }),
              },
              operation,
            );
            return {
              directory: requiredString(
                result.directory,
                "Worktree strategy create result directory must be a non-empty string",
              ),
            };
          },
          remove(input, operation) {
            return Promise.resolve(registration.strategy.remove(input, operation));
          },
          async list(sourceDirectory, operation) {
            const entries = await registration.strategy.list(sourceDirectory, operation);
            return entries.map((entry) => ({
              directory: requiredString(
                entry.directory,
                "Worktree strategy list directory must be a non-empty string",
              ),
              type: entry.type,
            }));
          },
        });
      });
      return () => nativeRegistration.dispose();
    },
  };
}
