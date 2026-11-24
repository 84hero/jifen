'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import PayPinForm from '@/components/PayPinForm';
import Spinner from '@/components/Spinner';
import { withBase } from '@/lib/base-path';
import type { KidState } from '@/lib/app-types';

const STATUS_TEXT: Record<string, { label: string; cls: string }> = {
  pending: { label: '等领取', cls: 'bg-[#FFF2E2] text-[#A8621F]' },
  done: { label: '已领取', cls: 'bg-[#E6F6EC] text-[#2E9963]' },
  refunded: { label: '已退回', cls: 'bg-[#F1ECE5] text-[#9A7A5D]' },
};

export default function KidMePage() {
  const router = useRouter();
  const [state, setState] = useState<KidState | null>(null);

  useEffect(() => {
    let alive = true;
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
    return () => {
      alive = false;
    };
  }, [router]);

  function reload() {
    fetch(withBase('/api/kid/state'), { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (data.ok) setState(data as KidState);
      })
      .catch(() => {});
  }

  if (!state) {
    return (
      <main className="px-4 pb-32 pt-10">
        <div className="mx-auto w-full max-w-[560px]">
          <div className="card flex items-center justify-center gap-3 p-10 text-sm font-bold text-[#9A7A5D]">
            <Spinner size={18} /> 正在翻我的小账本…
          </div>
        </div>
      </main>
    );
  }

  const kid = state.kid;
  const preview = Boolean(state.preview);

  return (
    <main className="px-4 pb-32 pt-3">
      <div className="mx-auto w-full max-w-[560px]">
        <h1 className="text-[22px] font-black">我的小账本</h1>
        <p className="mt-1 text-xs text-[#9A7A5D]">
          {state.family.name}
          {kid.age != null ? ` · ${kid.age} 岁啦` : ''}
        </p>

        <div className="mt-4 grid grid-cols-3 gap-3">
          <div className="card p-4 text-center">
            <p className="num text-2xl font-black text-[#2E9963]">{kid.earned}</p>
            <p className="mt-1 text-[11px] font-bold text-[#9A7A5D]">一共挣到</p>
          </div>
          <div className="card p-4 text-center">
            <p className="num text-2xl font-black text-[#E2603F]">{kid.spent}</p>
            <p className="mt-1 text-[11px] font-bold text-[#9A7A5D]">花掉的</p>
          </div>
          <div className="card p-4 text-center">
            <p className="num text-2xl font-black text-[#F2A61E]">{kid.youjia}</p>
            <p className="mt-1 text-[11px] font-bold text-[#9A7A5D]">优+ 个数</p>
          </div>
        </div>

        {preview ? (
          <section className="card mt-4 p-5">
            <p className="text-sm font-black">👀 家长预览模式</p>
            <p className="mt-1 text-xs text-[#9A7A5D]">这是孩子看到的「我的」页面。预览只读，设置密码请退出后用孩子身份进入。</p>
          </section>
        ) : (
          <section className="card mt-4 p-5">
            <PayPinForm hasPin={kid.hasPin} onChanged={reload} />
          </section>
        )}

        <h2 className="mt-6 text-base font-black">我的兑换</h2>
        <div className="card mt-3 overflow-hidden">
          {state.redemptions.length === 0 ? (
            <p className="p-5 text-center text-sm text-[#9A7A5D]">还没换过心愿，去心愿屋看看吧</p>
          ) : (
            state.redemptions.map((r, i) => (
              <div key={r.id} className={`flex items-center gap-3 px-4 py-3 ${i > 0 ? 'border-t border-[#F5EADB]' : ''}`}>
                <span className="text-2xl">{r.giftEmoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-black">{r.giftName}</p>
                  <p className="text-xs text-[#9A7A5D]">
                    {r.requestedAt.slice(5, 16)} · {r.cost} {state.family.pointName}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-black ${STATUS_TEXT[r.status].cls}`}>
                  {STATUS_TEXT[r.status].label}
                </span>
              </div>
            ))
          )}
        </div>

        {!preview ? (
          <section className="card mt-4 p-5">
            <Link href="/login" className="flex items-center justify-between">
              <div>
                <p className="text-sm font-black">家长入口</p>
                <p className="mt-1 text-xs text-[#9A7A5D]">加{state.family.pointName}需要家长的密码</p>
              </div>
              <span className="text-sm font-bold text-[#A8621F]">去登录 →</span>
            </Link>
            <div className="divider my-4" />
            <p className="text-xs text-[#9A7A5D]">想换一个小朋友？点左上角头像 ⇄ 就能换人。</p>
          </section>
        ) : null}

        <p className="mt-6 text-center text-xs text-[#C0A78D]">{state.family.pointName}是努力攒出来的，慢慢来 ❤️</p>
      </div>
    </main>
  );
}
