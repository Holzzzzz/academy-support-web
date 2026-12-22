import type { NextRequest } from "next/server";

/**
 * IP клиента из заголовков прокси. За доверенным Nginx должен стоять
 * X-Forwarded-For/X-Real-IP; при прямом доступе по LAN адрес может быть
 * недоступен — тогда используется общий бакет с более высоким лимитом.
 */
export function clientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "unknown";
}
