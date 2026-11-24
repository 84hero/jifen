import crypto from 'node:crypto';
import { isCodeTaken } from './db';

/** 家庭编码：5 位大小写字母 + 数字，去掉容易看错的 0/O/1/l/I */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

export const FAMILY_CODE_RE = /^[A-Za-z0-9]{5}$/;

export function isFamilyCode(value: unknown): value is string {
  return typeof value === 'string' && FAMILY_CODE_RE.test(value.trim());
}

export function normalizeFamilyCode(value: unknown): string {
  return String(value ?? '').trim();
}

/** 生成不重复的 5 位家庭编码 */
export function generateFamilyCode(): string {
  for (let attempt = 0; attempt < 64; attempt += 1) {
    let code = '';
    for (let i = 0; i < 5; i += 1) code += ALPHABET[crypto.randomInt(ALPHABET.length)];
    if (!isCodeTaken(code)) return code;
  }
  throw new Error('无法生成可用的家庭编码，请重试');
}
