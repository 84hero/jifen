/**
 * 应用版本号：部署时改这里（NEXT_PUBLIC_APP_VERSION 也可以在构建期覆盖）。
 * 用途：页面「关于」展示、接口返回，方便确认线上跑的是哪一版。
 * 静态资源文件名自带 hash，不再用版本段做资源前缀。
 */
export const APP_VERSION = (process.env.NEXT_PUBLIC_APP_VERSION ?? '20261154.007').trim();
export const VERSION_LABEL = `v${APP_VERSION}`;
