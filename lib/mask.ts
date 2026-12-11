/**
 * 手机号脱敏：任何长度都不得原样展示。
 * 11 位标准号码固定「前 3 + **** + 后 4」；其他长度只留末 2 位，其余全部打码。
 * 完整号码只在编辑表单与接口入参里使用，列表等展示位置统一走这里。
 */
export function maskPhone(phone: string | null | undefined): string {
  const raw = (phone ?? '').trim();
  if (!raw) return '';
  const chars = Array.from(raw);
  if (chars.length === 11) return `${chars.slice(0, 3).join('')}****${chars.slice(7).join('')}`;
  const keep = 2;
  if (chars.length <= keep) return '*'.repeat(chars.length);
  return '*'.repeat(chars.length - keep) + chars.slice(chars.length - keep).join('');
}