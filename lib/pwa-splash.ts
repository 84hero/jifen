import { withBase } from './base-path';
import { APP_VERSION } from './version';

/** 覆盖常见 iPhone / iPad 的竖屏和横屏启动图，避免 iOS PWA 启动时先白屏 */
const DEVICES: Array<{ width: number; height: number; dpr: number }> = [
  { width: 320, height: 568, dpr: 2 },
  { width: 375, height: 667, dpr: 2 },
  { width: 375, height: 812, dpr: 3 },
  { width: 390, height: 844, dpr: 3 },
  { width: 393, height: 852, dpr: 3 },
  { width: 402, height: 874, dpr: 3 },
  { width: 414, height: 736, dpr: 3 },
  { width: 414, height: 896, dpr: 2 },
  { width: 414, height: 896, dpr: 3 },
  { width: 428, height: 926, dpr: 3 },
  { width: 430, height: 932, dpr: 3 },
  { width: 440, height: 956, dpr: 3 },
  { width: 744, height: 1133, dpr: 2 },
  { width: 768, height: 1024, dpr: 2 },
  { width: 810, height: 1080, dpr: 2 },
  { width: 820, height: 1180, dpr: 2 },
  { width: 834, height: 1112, dpr: 2 },
  { width: 834, height: 1194, dpr: 2 },
  { width: 1024, height: 1366, dpr: 2 },
];

export const APPLE_STARTUP_IMAGES = DEVICES.flatMap(({ width, height, dpr }) => {
  const pxWidth = width * dpr;
  const pxHeight = height * dpr;
  const file = (w: number, h: number) => withBase(`/splash/${w}x${h}.png?v=${APP_VERSION}`);
  return [
    {
      url: file(pxWidth, pxHeight),
      media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)`,
    },
    {
      url: file(pxHeight, pxWidth),
      media: `(device-width: ${height}px) and (device-height: ${width}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: landscape)`,
    },
  ];
});
