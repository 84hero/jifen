import type { MetadataRoute } from 'next';
import { withBase } from '@/lib/base-path';
import { APP_VERSION } from '@/lib/version';

export const dynamic = 'force-static';

/**
 * 静态导出下的通用 PWA manifest。
 * 家庭码页面改为 /entry?code=，运行时无法为未知家庭生成 manifest，
 * 安装后统一进入入口页，由入口页按当前登录角色跳转。
 */
export default function manifest(): MetadataRoute.Manifest {
  const v = `?v=${APP_VERSION}`;
  return {
    name: '优+心愿罐',
    short_name: '心愿罐',
    description: '把每一个优+存进心愿罐，攒够了换心愿',
    start_url: withBase('/'),
    scope: withBase('/'),
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#FFF8EE',
    theme_color: '#FF8A3D',
    lang: 'zh-CN',
    icons: [
      { src: withBase('/icon-192.png') + v, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: withBase('/icon-512.png') + v, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: withBase('/icon-512.png') + v, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
