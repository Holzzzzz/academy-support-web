import type { NextRequest } from "next/server";
import { publicBaseUrl } from "@/lib/server/env";
import { ApiError } from "@/lib/server/errors";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function normalizeOrigin(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

export interface SameOriginInput {
  method: string;
  origin: string | null;
  referer: string | null;
  expectedOrigins: string[];
}

/**
 * Проверка CSRF для браузерных мутаций. Отсутствие Origin и Referer тоже
 * считается ошибкой: серверные интеграции используют отдельные internal-роуты
 * с X-Internal-Api-Key.
 */
export function isSameOrigin(input: SameOriginInput): boolean {
  if (!MUTATING_METHODS.has(input.method.toUpperCase())) return true;
  const actual = normalizeOrigin(input.origin ?? input.referer);
  if (!actual) return false;
  return input.expectedOrigins.some(
    (expected) => normalizeOrigin(expected) === actual,
  );
}

function expectedOrigins(request: NextRequest): string[] {
  const origins = new Set<string>();
  const add = (value: string | null | undefined) => {
    const origin = normalizeOrigin(value);
    if (origin) origins.add(origin);
  };

  add(request.nextUrl.origin);
  add(publicBaseUrl());

  const proto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    request.nextUrl.protocol.replace(":", "");
  const host = request.headers.get("host");
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  if (host) add(`${proto}://${host}`);
  if (forwardedHost) add(`${proto}://${forwardedHost}`);
  return [...origins];
}

/** Возвращает ApiError для недопустимого источника или null, если запрос разрешён. */
export function getOriginMismatch(request: NextRequest): ApiError | null {
  if (
    !isSameOrigin({
      method: request.method,
      origin: request.headers.get("origin"),
      referer: request.headers.get("referer"),
      expectedOrigins: expectedOrigins(request),
    })
  ) {
    return new ApiError(
      403,
      "ORIGIN_MISMATCH",
      "Запрос с недопустимого источника.",
    );
  }
  return null;
}
