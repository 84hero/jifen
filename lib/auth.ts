import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { getMemberRow } from './db';

const SECRET = process.env.SESSION_SECRET ?? 'family-points-local-secret';
export const SESSION_COOKIE = 'fp_session';
/** 家长进入「孩子视角」时记录正在预览哪个孩子，只读，不换登录身份 */
export const PREVIEW_COOKIE = 'fp_preview_kid';

export type Session = {
  role: 'parent' | 'kid';
  id: string;
  name: string;
  familyId: string;
  ts: number;
  /** 会话版本：登录 / 修改密码时递增，旧 token 立即失效 */
  sv?: number;
};

export const PARENT_PIN_MIN = 6;
export const PARENT_PIN_MAX = 12;
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 32;

/** 小朋友的支付密码固定 4 位 */
export function isPin(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}$/.test(value);
}

/** 家长登录密码：6-32 位，字母数字符号都行，不能有空格 */
export function isPassword(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value.length < PASSWORD_MIN || value.length > PASSWORD_MAX) return false;
  return !/\s/.test(value);
}

/** 中国大陆手机号 */
export function isPhone(value: unknown): value is string {
  return typeof value === 'string' && /^1[3-9]\d{9}$/.test(value.trim());
}

/** 兼容旧调用：家长密码至少 6 位数字（仅用于迁移期老数据校验） */
export function isParentPin(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (!/^\d+$/.test(value)) return false;
  return value.length >= PARENT_PIN_MIN && value.length <= PARENT_PIN_MAX;
}

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(8).toString('hex');
  const hash = crypto.scryptSync(pin, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPin(pin: string, stored?: string | null): boolean {
  if (!stored) return false;
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const got = crypto.scryptSync(pin, salt, 32);
  const target = Buffer.from(hash, 'hex');
  return got.length === target.length && crypto.timingSafeEqual(got, target);
}

/** 家长密码与支付密码都用同一套 scrypt，只是命名更直白 */
export const hashPassword = hashPin;
export const verifyPassword = verifyPin;

/** 安全问题答案：忽略首尾空白、大小写和中间空格 */
export function normalizeAnswer(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
}

export function hashAnswer(answer: string): string {
  return hashPin(normalizeAnswer(answer));
}

export function verifyAnswer(answer: unknown, stored?: string | null): boolean {
  if (!stored) return false;
  return verifyPin(normalizeAnswer(answer), stored);
}

function sign(payload: string): string {
  return crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
}

export function createToken(s: Omit<Session, 'ts'>): string {
  const payload = Buffer.from(JSON.stringify({ ...s, ts: Date.now() })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function parseToken(token: string): Session | null {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  if (sign(payload) !== sig) return null;
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Session;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = parseToken(token);
  if (!session) return null;

  // 每次请求回查数据库：成员被删除、角色变化、家庭不再存在时，旧 cookie 立即失效
  const member = getMemberRow(session.id);
  if (!member || member.role !== session.role) return null;
  if (session.familyId && member.familyId !== session.familyId) return null;

  // 兼容没有 sv 的旧 cookie（视为第 1 版）；重新登录或改密码后版本递增，旧会话失效
  const tokenVersion = Number(session.sv ?? 1);
  const currentVersion = Number(member.sessionVersion ?? 1);
  if (!Number.isFinite(tokenVersion) || tokenVersion !== currentVersion) return null;

  session.familyId = member.familyId;
  session.name = member.name;
  return session;
}

export async function setSessionCookie(s: Omit<Session, 'ts'>): Promise<void> {
  const jar = await cookies();
  const member = getMemberRow(s.id);
  jar.set(SESSION_COOKIE, createToken({ ...s, sv: member?.sessionVersion ?? 1 }), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    // 会话不按时间过期：只在新登录、修改密码、成员被移除时失效
    maxAge: 60 * 60 * 24 * 3650,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function setPreviewKid(kidId: string): Promise<void> {
  const jar = await cookies();
  jar.set(PREVIEW_COOKIE, kidId, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 2,
  });
}

export async function clearPreviewKid(): Promise<void> {
  const jar = await cookies();
  jar.delete(PREVIEW_COOKIE);
}

export async function getPreviewKidId(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(PREVIEW_COOKIE)?.value ?? null;
}

/**
 * 孩子视角会话：真正的孩子会话直接用；
 * 家长会话只有在「预览某个孩子」时才返回一个只读的临时孩子会话。
 */
export async function getKidViewSession(): Promise<{ session: Session; preview: boolean } | null> {
  const s = await getSession();
  if (!s) return null;
  if (s.role === 'kid') {
    const member = getMemberRow(s.id);
    if (!member || member.role !== 'kid' || member.familyId !== s.familyId) return null;
    return { session: s, preview: false };
  }
  if (s.role !== 'parent') return null;

  const parent = getMemberRow(s.id);
  if (!parent || parent.role !== 'parent' || parent.familyId !== s.familyId) return null;

  const kidId = await getPreviewKidId();
  if (!kidId) return null;
  const member = getMemberRow(kidId);
  if (!member || member.role !== 'kid' || member.familyId !== s.familyId) return null;
  return {
    session: { role: 'kid', id: member.id, name: member.name, familyId: member.familyId, ts: Date.now() },
    preview: true,
  };
}

