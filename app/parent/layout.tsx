'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import SoundRoleGate from '@/components/SoundRoleGate';
import Spinner from '@/components/Spinner';
import TabBar from '@/components/TabBar';
import { withBase } from '@/lib/base-path';
import type { MeState } from '@/lib/app-types';

export default function ParentLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch(withBase('/api/me'), { cache: 'no-store' })
      .then((res) => res.json())
      .then((data: MeState & { ok?: boolean }) => {
        if (!alive) return;
        if (!data.ok || data.session?.role !== 'parent') {
          router.replace('/login');
          return;
        }
        setReady(true);
      })
      .catch(() => {
        if (alive) router.replace('/login');
      });
    return () => {
      alive = false;
    };
  }, [router]);

  return (
    <div className="app-shell page-bg-parent safe-top" style={{ '--accent': '#2FB6A8' } as CSSProperties}>
      <SoundRoleGate quiet />
      <div className="app-body">
        {ready ? (
          children
        ) : (
          <div className="flex items-center justify-center gap-2 px-4 pt-24 text-sm font-bold text-[#9A7A5D]">
            <Spinner size={16} /> 正在进入家长中心…
          </div>
        )}
      </div>
      <TabBar
        items={[
          { href: '/parent', label: '首页', icon: '🏡' },
          { href: '/parent/records', label: '记录', icon: '📒' },
          { href: '/parent/gifts', label: '心愿', icon: '🎁' },
          { href: '/parent/settings', label: '设置', icon: '⚙️' },
        ]}
      />
    </div>
  );
}
