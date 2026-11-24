import crypto from 'node:crypto';

/** 兼容历史数据里的 YYYYMMDD，统一成 YYYY-MM-DD */
export function normalizeBirthdate(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  if (/^\d{8}$/.test(value)) return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return null;
}

/** 孩子默认支付密码：生日月日（MMDD），例如 2019-12-18 -> 1218 */
export function defaultKidPin(birthdate: string | null | undefined): string | null {
  const normalized = normalizeBirthdate(birthdate);
  if (!normalized) return null;
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(normalized)!;
  const month = Number(m[1]);
  const day = Number(m[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${m[1]}${m[2]}`;
}

/** 与 lib/auth 的 hashPin 格式一致，供数据库迁移时回填默认 PIN 使用 */
export function hashKidPin(pin: string): string {
  const salt = crypto.randomBytes(8).toString('hex');
  const hash = crypto.scryptSync(pin, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}
