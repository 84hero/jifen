import type { Metadata, Viewport } from 'next';
import { withBase } from '@/lib/base-path';
import { APPLE_STARTUP_IMAGES } from '@/lib/pwa-splash';
import './globals.css';

export const metadata: Metadata = {
  title: '优+心愿罐',
  description: '把每一个优+存进心愿罐，攒够了换心愿',
  applicationName: '优+心愿罐',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: '心愿罐',
    startupImage: APPLE_STARTUP_IMAGES,
  },
  icons: {
    icon: [
      { url: withBase('/icon-192.png'), sizes: '192x192', type: 'image/png' },
      { url: withBase('/icon-512.png'), sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: withBase('/apple-touch-icon.png'), sizes: '180x180', type: 'image/png' }],
  },
  manifest: withBase('/manifest.webmanifest'),
};

export const viewport: Viewport = {
  themeColor: '#FFF8EE',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
