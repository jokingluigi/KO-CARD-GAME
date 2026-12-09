import { createHash, timingSafeEqual } from "node:crypto";
import type { Request } from "express";

/** 개발용 카탈로그 읽기 비밀값 확인(32자 이상, Bearer, 길이 노출 없는 비교). */
const digest = (value: string) => createHash("sha256").update(value).digest();

export function devCatalogAuthorized(request: Pick<Request, "header">, token = process.env.DEV_CATALOG_READ_TOKEN): boolean {
  if (!token || token.length < 32) return false;
  const header = request.header("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
  return given.length > 0 && timingSafeEqual(digest(given), digest(token));
}

