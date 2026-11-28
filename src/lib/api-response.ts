import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { logger } from "./logger";

export function apiOk<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

export function apiCreated<T>(data: T) {
  return apiOk(data, 201);
}

export function apiError(message: string, status = 400, details?: unknown) {
  return NextResponse.json(
    {
      ok: false,
      error: message,
      ...(details !== undefined ? { details } : {}),
    },
    { status }
  );
}

export function handleApiError(err: unknown) {
  if (err instanceof ZodError) {
    return apiError("Validation failed", 400, err.flatten().fieldErrors);
  }
  if (err instanceof Error) {
    if (err.message === "UNAUTHORIZED") {
      return apiError("Authentication required", 401);
    }
    if (err.message === "NOT_FOUND") {
      return apiError("Resource not found", 404);
    }
    if (err.message === "CONFLICT") {
      return apiError("Resource already exists or conflicts", 409);
    }
    logger.error("API error", { error: err });
    return apiError(err.message || "Internal server error", 500);
  }
  logger.error("Unknown API error", { error: String(err) });
  return apiError("Internal server error", 500);
}
