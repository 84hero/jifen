import type { NextConfig } from 'next';
import { BASE_PATH } from './lib/base-path';

const basePath = BASE_PATH || undefined;

// 全站静态导出：页面在构建期生成到 out/，所有数据交互走独立的 Go API。
// 不再使用 assetPrefix 的版本段和 rewrites，openresty 直接提供 /jifen 下的静态文件。
const nextConfig: NextConfig = {
  basePath,
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  experimental: {
    inlineCss: true,
  },
};

export default nextConfig;
