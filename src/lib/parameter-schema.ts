import * as z from "zod";

export const MAX_KEY_BYTES = 512;
export const MAX_VALUE_BYTES = 8 * 1024;

const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/;

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function normalizeKey(input: string): string {
  return `/${input.trim().replace(/^\/+/, "")}`;
}

export function keyError(input: string): string | null {
  if (input.trim().length === 0) return "Key is required";

  const key = normalizeKey(input);

  if (byteLength(key) > MAX_KEY_BYTES) {
    return `Key must be at most ${MAX_KEY_BYTES} bytes`;
  }
  if (key === "/") return "Key needs at least one segment, like /app/name";
  if (key.endsWith("/")) return "Key must not end with a slash";
  if (key.includes("//")) return "Key must not contain an empty segment";
  if (CONTROL_CHARS.test(key)) return "Key must not contain control characters";

  return null;
}

export const parameterSchema = z.object({
  key: z.string().superRefine((value, ctx) => {
    const error = keyError(value);
    if (error) ctx.addIssue({ code: "custom", message: error });
  }),
  value: z
    .string()
    .min(1, "Value is required")
    .refine(
      (value) => byteLength(value) <= MAX_VALUE_BYTES,
      `Value must be at most ${MAX_VALUE_BYTES} bytes`,
    ),
  encrypted: z.boolean(),
});

export type ParameterFormValues = {
  key: string;
  value: string;
  encrypted: boolean;
};

export function defaultParameterValues(prefix: string): ParameterFormValues {
  return {
    key: prefix === "/" ? "/" : `${prefix}/`,
    value: "",
    encrypted: true,
  };
}
