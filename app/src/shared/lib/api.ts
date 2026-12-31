import * as validation from "valibot";
import { jsonValue, parsePayload, payloadMessage, sessionResponse } from "@/shared/lib/schemas.js";
import type { JsonValue, PayloadSchema } from "@/shared/lib/schemas.js";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function api(path: string, opts?: RequestInit): Promise<JsonValue> {
  const response = await fetch(
    path,
    Object.assign({ headers: { "Content-Type": "application/json" } }, opts),
  );

  if (!response.ok) {
    const errorPayload: unknown = await response.json().catch(() => ({}));
    const message = payloadMessage(errorPayload) ?? `HTTP ${response.status}`;
    throw new ApiError(message, response.status);
  }

  return validation.parse(jsonValue, await response.json().catch(() => ({})));
}

export async function apiParsed<T>(
  path: string,
  schema: PayloadSchema<T>,
  opts?: RequestInit,
): Promise<T> {
  return parsePayload(schema, await api(path, opts));
}

export const getSession = () => apiParsed("/api/me", sessionResponse);
