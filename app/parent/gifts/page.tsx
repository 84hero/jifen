'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import GiftsAdmin from '@/components/GiftsAdmin';
import Spinner from '@/components/Spinner';
import { withBase } from '@/lib/base-path';
import type { ParentGiftsState } from '@/lib/app-types';

export default function ParentGiftsPage() {
  const router = useRouter();
  const [state, setState] = useState<ParentGiftsState | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(withBase('/api/parent/gifts'), { cache: 'no-store' })
      .then((res) => res.json())
      .then((data: ParentGiftsState & { ok?: boolean }) => {
        if (!alive) return;
        if (!data.ok) {
          router.replace('/login');
          return;
        }
        setState(data);
      })
      .catch(() => {
        if (alive) router.replace('/login');
      });
    return () => {
      alive = false;
    };
  }, [router]);

  if (!state) {
    return (
      <main className="px-4 pb-32 pt-6">
        <div className="mx-auto flex w-full max-w-[560px] items-center justify-center gap-2 pt-20 text-sm font-bold text-[#9A7A5D]">
          <Spinner size={16} /> 正在加载心愿…
        </div>
      </main>
    );
  }

  return (
    <main className="px-4 pb-32 pt-6">
      <div className="mx-auto w-full max-w-[560px]">
        <div className="flex items-end justify-between">
          <div>
            <h1 className="text-[26px] font-black leading-tight">心愿管理</h1>
            <p className="mt-1 text-sm text-[#9A7A5D]">定好价格，孩子自己攒{state.point.name}来换</p>
          </div>
          <span className="chip">待确认 {state.total}</span>
        </div>

        <div className="mt-5">
          <GiftsAdmin
            gifts={state.gifts}
            pending={state.pending}
            pointName={state.point.name}
            pointEmoji={state.point.emoji}
          />
        </div>

        <div className="card mt-4 p-5">
          <h2 className="text-sm font-black">兑换记录</h2>
          <p className="mt-1 text-xs text-[#9A7A5D]">
            孩子兑换时已经扣{state.point.name}，你只要确认「给没给」；没给就点退回，{state.point.name}会还回去
          </p>
          <Link href="/parent/records" className="mt-3 inline-block text-xs font-bold text-[#0E8C7F]">
            查看全部{state.point.name}流水 →
          </Link>
        </div>
      </div>
    </main>
  );
}
