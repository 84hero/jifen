'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import KidTopBar from '@/components/KidTopBar';
import SoundRoleGate from '@/components/SoundRoleGate';
import Spinner from '@/components/Spinner';
import TabBar from '@/components/TabBar';
import { withBase } from '@/lib/base-path';
import type { KidState } from '@/lib/app-types';

export default function KidLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<KidState | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(withBase('/api/kid/state'), { cache: 'no-store' })
      .then((res) => res.json())
      .then((data: KidState & { ok?: boolean }) => {
        if (!alive) return;
        if (!data.ok) {
          router.replace('/');
          return;
        }
        setState(data);
      })
      .catch(() => {
        if (alive) router.replace('/');
      });
    return () => {
      alive = false;
    };
  }, [router]);

  if (!state) {
    return (
      <div className="app-shell page-bg">
        <SoundRoleGate quiet />
        <div className="flex min-h-dvh items-center justify-center gap-2 text-sm font-bold text-[#9A7A5D]">
          <Spinner size={18} /> 正在打开…
        </div>
      </div>
    );
  }

  const preview = Boolean(state.preview);
  return (
    <div className="app-shell page-bg" style={{ '--accent': state.kid.color } as CSSProperties}>
      <SoundRoleGate quiet={preview} />
      <KidTopBar
        kid={{
          id: state.kid.id,
          name: state.kid.name,
          emoji: state.kid.emoji,
          color: state.kid.color,
        }}
        kids={state.kids ?? []}
        preview={preview}
      />
      <div className="app-body">{children}</div>
      <TabBar
        items={[
          { href: '/kid', label: '首页', icon: '🏠' },
          { href: '/kid/records', label: '记录', icon: '📒' },
          { href: '/kid/gifts', label: '心愿', icon: '🎁' },
          { href: '/kid/inspire', label: '激励', icon: '🌟' },
          { href: '/kid/me', label: '我的', icon: '🙂' },
        ]}
      />
    </div>
  );
}
