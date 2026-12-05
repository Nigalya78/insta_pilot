import type { FieldErrors, FieldValues, Resolver } from "react-hook-form";
import type { ZodType } from "zod";

/**
 * Lightweight Zod resolver for React Hook Form without requiring @hookform/resolvers.
 */
export function createZodResolver<T extends FieldValues>(
  schema: ZodType<T>
): Resolver<T> {
  return async (values) => {
    const parsed = schema.safeParse(values);
    if (parsed.success) {
      return { values: parsed.data, errors: {} };
    }

    const errors: Record<string, unknown> = {};
    for (const issue of parsed.error.issues) {
      const path = issue.path;
      if (path.length === 0) continue;

      let curr = errors;
      for (let i = 0; i < path.length - 1; i++) {
        const key = String(path[i]);
        if (!curr[key] || typeof curr[key] !== "object") {
          curr[key] = {};
        }
        curr = curr[key] as Record<string, unknown>;
      }
      const leaf = String(path[path.length - 1]);
      if (!curr[leaf]) {
        curr[leaf] = { type: issue.code, message: issue.message };
      }
    }

    return {
      values: {} as Record<string, never>,
      errors: errors as FieldErrors<T>,
    };
  };
}
