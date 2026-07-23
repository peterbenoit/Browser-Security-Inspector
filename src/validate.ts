import type { FormObservation, PageObservation, ResourceObservation } from "./model";

/**
 * The collector runs inside an untrusted page context. A hostile page can override
 * globals, return unexpected shapes, or mutate prototypes, so the service worker must
 * not trust the returned value's shape before feeding it into rules or storage.
 */
export function validateObservation(value: unknown): PageObservation {
  const source = expectObject(value, "observation");

  const observation: PageObservation = {
    pageUrl: expectString(source.pageUrl, "observation.pageUrl"),
    title: expectString(source.title, "observation.title"),
    forms: expectArray(source.forms, "observation.forms").map(validateForm),
    resources: expectArray(source.resources, "observation.resources").map(validateResource),
    inlineScriptCount: expectNonNegativeInteger(source.inlineScriptCount, "observation.inlineScriptCount"),
    inlineHandlerCount: expectNonNegativeInteger(source.inlineHandlerCount, "observation.inlineHandlerCount"),
    collectedAt: expectString(source.collectedAt, "observation.collectedAt"),
    budgetExceeded: expectBoolean(source.budgetExceeded, "observation.budgetExceeded")
  };

  // A malformed pageUrl would otherwise surface as an unhandled exception deep in rules.ts.
  new URL(observation.pageUrl);

  return observation;
}

function validateForm(value: unknown, index: number): FormObservation {
  const source = expectObject(value, `observation.forms[${index}]`);
  const form: FormObservation = {
    action: expectString(source.action, `observation.forms[${index}].action`),
    method: expectString(source.method, `observation.forms[${index}].method`),
    hasPassword: expectBoolean(source.hasPassword, `observation.forms[${index}].hasPassword`),
    sensitiveFieldCount: expectNonNegativeInteger(
      source.sensitiveFieldCount,
      `observation.forms[${index}].sensitiveFieldCount`
    ),
    passwordAutocomplete:
      source.passwordAutocomplete === null
        ? null
        : expectString(source.passwordAutocomplete, `observation.forms[${index}].passwordAutocomplete`)
  };
  new URL(form.action);
  return form;
}

function validateResource(value: unknown, index: number): ResourceObservation {
  const source = expectObject(value, `observation.resources[${index}]`);
  const kind = source.kind;
  if (kind !== "script" && kind !== "iframe") {
    throw new SchemaError(`observation.resources[${index}].kind`, "\"script\" or \"iframe\"", kind);
  }
  const resource: ResourceObservation = {
    url: expectString(source.url, `observation.resources[${index}].url`),
    kind,
    integrity:
      source.integrity === null ? null : expectString(source.integrity, `observation.resources[${index}].integrity`),
    crossOrigin: expectBoolean(source.crossOrigin, `observation.resources[${index}].crossOrigin`)
  };
  new URL(resource.url);
  return resource;
}

class SchemaError extends Error {
  constructor(path: string, expected: string, actual: unknown) {
    super(`Invalid page observation at ${path}: expected ${expected}, received ${describe(actual)}.`);
    this.name = "SchemaError";
  }
}

function describe(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "an array";
  return typeof value;
}

function expectObject(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new SchemaError(path, "an object", value);
  }
  return value as Record<string, unknown>;
}

function expectArray(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw new SchemaError(path, "an array", value);
  return value;
}

function expectString(value: unknown, path: string): string {
  if (typeof value !== "string") throw new SchemaError(path, "a string", value);
  return value;
}

function expectBoolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") throw new SchemaError(path, "a boolean", value);
  return value;
}

function expectNonNegativeInteger(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new SchemaError(path, "a non-negative integer", value);
  }
  return value;
}
