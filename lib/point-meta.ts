export const DEFAULT_POINT_NAME = '积分';
export const DEFAULT_POINT_EMOJI = '💰';
export const POINT_NAME_MAX = 4;
export const POINT_EMOJI_INPUT_MAX = 12;

/** 预设图标，家长也可以直接粘贴任意 emoji */
export const POINT_EMOJI_PRESETS = ['💰', '💎', '🪙', '⭐', '🌟', '🏆', '🎁', '🍬', '🧸', '🥇'];

/** 按 Unicode 码点计数，中文按字数算 */
export function charCount(value: string): number {
  return Array.from(value).length;
}

/** 按字素簇计数，一个组合 emoji（含肤色、ZWJ、旗帜）算 1 个 */
export function graphemeCount(value: string): number {
  if (!value) return 0;
  const Segmenter = (
    Intl as unknown as {
      Segmenter?: new (
        locale?: string,
        options?: { granularity: string },
      ) => { segment: (input: string) => Iterable<unknown> };
    }
  ).Segmenter;
  if (!Segmenter) return charCount(value);
  return Array.from(new Segmenter('zh', { granularity: 'grapheme' }).segment(value)).length;
}

export function normalizePointName(value: unknown): string {
  return String(value ?? '').trim();
}

export function normalizePointEmoji(value: unknown): string {
  return String(value ?? '').trim();
}
