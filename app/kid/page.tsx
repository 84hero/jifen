'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Spinner from '@/components/Spinner';
import PointsBump from '@/components/PointsBump';
import { withBase } from '@/lib/base-path';
import { speak, warmUpAudio } from '@/lib/sfx';
import type { KidState } from '@/lib/app-types';

export default function KidHome() {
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

  // 爸爸妈妈在别的设备加分后，回到 App 时自动拉一次，积分会带动效跳一下
  useEffect(() => {
    const pull = () => {
      fetch(withBase('/api/kid/state'), { cache: 'no-store' })
        .then((res) => res.json())
        .then((data) => {
          if (data.ok) setState(data as KidState);
        })
        .catch(() => {});
    };
    window.addEventListener('focus', pull);
    return () => window.removeEventListener('focus', pull);
  }, []);

  if (!state) {
    return (
      <main className="px-4 pb-32 pt-10">
        <div className="mx-auto w-full max-w-[560px]">
          <div className="card flex items-center justify-center gap-3 p-10 text-sm font-bold text-[#9A7A5D]">
            <Spinner size={18} /> 正在打开我的账本…
          </div>
        </div>
      </main>
    );
  }

  const kid = state.kid;
  const gifts = state.gifts;
  const nextGift = gifts.filter((g) => g.cost > kid.balance).sort((a, b) => a.cost - b.cost)[0];
  const affordable = gifts.filter((g) => g.cost <= kid.balance).length;
  const recent = state.records.slice(0, 5);
  const gap = nextGift ? nextGift.cost - kid.balance : 0;
  const pct = nextGift ? Math.max(0, Math.min(99, Math.round((kid.balance / nextGift.cost) * 100))) : 100;

  return (
    <main className="px-4 pb-32 pt-2">
      <div className="mx-auto w-full max-w-[560px]">
        <section className="card hero-kid relative mt-2 overflow-hidden p-6">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-bold text-white/85">我的 {state.family.pointEmoji} {state.family.pointName}</p>
              <div className="mt-1 flex items-baseline gap-2">
                <PointsBump
                  value={kid.balance}
                  className="num text-[64px] font-black leading-none"
                  badgeClassName="top-1 left-full ml-2 text-sm"
                />
                <span className="text-lg font-black text-white/85">{state.family.pointName}</span>
              </div>
            </div>
            <span className="rounded-full bg-white/25 px-3 py-1.5 text-xs font-black text-white">
              ⭐ 优+ {kid.youjia}
            </span>
          </div>

          {nextGift ? (
            <div className="relative z-10 mt-5 rounded-2xl bg-white/18 p-4">
              <p
                className="text-sm font-bold text-white"
                onClick={() => {
                  warmUpAudio();
                  speak(
                    `再攒 ${gap} ${state.family.pointName}，就能换 ${nextGift.name}。${nextGift.desc ?? ''}`,
                  );
                }}
              >
                再攒 <span className="num text-lg">{gap}</span> {state.family.pointName}，就能换「{nextGift.emoji} {nextGift.name}」
              </p>
              <div className="progress-track mt-3">
                <div className="progress-fill" style={{ width: `${pct}%` }} />
              </div>
            </div>
          ) : (
            <div className="relative z-10 mt-5 rounded-2xl bg-white/18 p-4 text-sm font-bold text-white">
              心愿屋里的都能换啦，去挑一个吧 🎉
            </div>
          )}

          <div className="pointer-events-none absolute -bottom-8 -right-3 text-[130px] leading-none opacity-15">
            ⭐
          </div>
        </section>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <Link href="/kid/gifts" className="card p-5 transition active:scale-[0.97]">
            <div className="text-[30px] leading-none">🎁</div>
            <div className="mt-2 text-base font-black">去换心愿</div>
            <div className="mt-0.5 text-xs text-[#9A7A5D]">{affordable} 个现在就能换</div>
          </Link>
          <Link href="/kid/records" className="card p-5 transition active:scale-[0.97]">
            <div className="text-[30px] leading-none">📒</div>
            <div className="mt-2 text-base font-black">看我的记录</div>
            <div className="mt-0.5 text-xs text-[#9A7A5D]">一共挣了 {kid.earned} {state.family.pointName}</div>
          </Link>
        </div>

        <section className="mt-7">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black">最近发生的事</h2>
            <Link href="/kid/records" className="text-xs font-bold text-[#A8621F]">
              全部 →
            </Link>
          </div>

          <div className="card mt-3 overflow-hidden">
            {recent.length === 0 ? (
              <p className="p-6 text-center text-sm text-[#9A7A5D]">还没有记录，加油呀！</p>
            ) : (
              recent.map((r, i) => (
                <div key={r.id} className={`flex items-center gap-3 px-4 py-3 ${i > 0 ? 'border-t border-[#F5EADB]' : ''}`}>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#FFF6EA] text-lg">
                    {r.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-sm font-black ${r.revokedAt ? 'text-[#B79B80] line-through' : ''}`}>
                      {r.title}
                    </p>
                    <p className="truncate text-xs text-[#9A7A5D]">
                      {r.createdAt.slice(5, 16)}
                      {r.note ? ` · ${r.note}` : ''}
                    </p>
                  </div>
                  <span
                    className={`num shrink-0 text-base font-black ${
                      r.revokedAt ? 'text-[#C4A88C] line-through' : r.amount > 0 ? 'text-[#2E9963]' : 'text-[#E2603F]'
                    }`}
                  >
                    {r.amount > 0 ? '+' : ''}
                    {r.amount}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
