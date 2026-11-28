/**
 * 应用可能部署在子路径（例如 https://app.new4.site/jifen）。
 * basePath 在构建期注入（NEXT_PUBLIC_BASE_PATH），运行时不可更改。
 */
export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');

export function withBase(path: string): string {
  if (!BASE_PATH) return path;
  if (!path.startsWith('/')) return `${BASE_PATH}/${path}`;
  if (path === BASE_PATH || path.startsWith(`${BASE_PATH}/`)) return path;
  return `${BASE_PATH}${path}`;
}
