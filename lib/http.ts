import { NextResponse } from 'next/server';
import { getSession } from './auth';
import { getFamily, getMemberRow } from './db';
import { APP_VERSION } from './version';

export function ok(data: Record<string, unknown> = {}): NextResponse {
  return NextResponse.json({ ok: true, version: APP_VERSION, ...data });
}

export function fail(message: string, status = 400, extra: Record<string, unknown> = {}): NextResponse {
  return NextResponse.json({ ok: false, version: APP_VERSION, message, ...extra }, { status });
}

/** 取真实客户端 IP：nginx/CF 隧道会带 x-forwarded-for */
export function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip')?.trim() || 'unknown';
}

/** 统一限流提示，避免每个接口各写一套 */
export function failRateLimit(retryAfterSeconds: number): NextResponse {
  const wait = retryAfterSeconds >= 60 ? `${Math.ceil(retryAfterSeconds / 60)} 分钟` : `${retryAfterSeconds} 秒`;
  return fail(`操作太频繁了，${wait}后再试`, 429, { retryAfterSeconds });
}

export async function readJson<T>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}

export async function requireParent() {
  const s = await getSession();
  if (!s || s.role !== 'parent') return null;
  // 已删除/已失效的家长不能靠旧 cookie 继续操作
  const member = getMemberRow(s.id);
  if (!member || member.role !== 'parent' || member.familyId !== s.familyId) return null;
  return s;
}

export async function requireKid() {
  const s = await getSession();
  if (!s || s.role !== 'kid') return null;
  const member = getMemberRow(s.id);
  if (!member || member.role !== 'kid' || member.familyId !== s.familyId) return null;
  return s;
}

/** 只有该家庭的 owner 才能通过（新增家长、重置家长密码、改安全问题） */
export async function requireOwner() {
  const s = await requireParent();
  if (!s) return null;
  const family = getFamily(s.familyId);
  if (!family || family.ownerMemberId !== s.id) return null;
  return s;
}

export function toInt(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

/** 主键统一是 UUID 字符串，这里只做去空白和空值判断 */
export function toId(value: unknown): string {
  return String(value ?? '').trim();
}
