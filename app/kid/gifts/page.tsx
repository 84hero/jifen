'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import KidGifts from '@/components/KidGifts';
import Spinner from '@/components/Spinner';
import PointsBump from '@/components/PointsBump';
import { withBase } from '@/lib/base-path';
import type { KidState } from '@/lib/app-types';

export default function KidGiftsPage() {
  const router = useRouter();
  const [state, setState] = useState<KidState | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => {
      fetch(withBase('/api/kid/state'), { cache: 'no-store' })
        .then((res) => res.json())
        .then((data) => {
          if (!alive) return;
          if (!data.ok) {
            router.replace('/');
            return;
          }
          setState(data as KidState);
        })
        .catch(() => {
          if (alive) router.replace('/');
        });
    };
    load();
    return () => {
      alive = false;
    };
  }, [router]);

  if (!state) {
    return (
      <main className="px-4 pb-32 pt-10">
        <div className="mx-auto w-full max-w-[560px]">
          <div className="card flex items-center justify-center gap-3 p-10 text-sm font-bold text-[#9A7A5D]">
            <Spinner size={18} /> 正在搬出心愿…
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="px-4 pb-32 pt-2">
      <div className="mx-auto w-full max-w-[560px]">
        <div className="flex items-end justify-between">
          <div>
            <h1 className="text-[26px] font-black leading-tight">心愿屋</h1>
            <p className="mt-1 text-sm text-[#9A7A5D]">攒够{state.family.pointName}，自己就能换</p>
          </div>
          <span className="num chip inline-flex items-center gap-1">
            {state.family.pointEmoji}
            <PointsBump value={state.kid.balance} badgeClassName="-top-5 left-full ml-1" /> {state.family.pointName}
          </span>
        </div>

        <KidGifts
          gifts={state.gifts}
          balance={state.kid.balance}
          hasPin={state.kid.hasPin}
          redemptions={state.redemptions}
          pointName={state.family.pointName}
          pointEmoji={state.family.pointEmoji}
          preview={state.preview}
          onChanged={() => {
            fetch(withBase('/api/kid/state'), { cache: 'no-store' })
              .then((res) => res.json())
              .then((data) => {
                if (data.ok) {
                  setState(data as KidState);
                  window.dispatchEvent(new Event('fp:changed'));
                }
              })
              .catch(() => {});
          }}
        />
      </div>
    </main>
  );
}
