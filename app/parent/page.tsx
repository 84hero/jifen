'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import QuickAdd from '@/components/QuickAdd';
import Spinner from '@/components/Spinner';
import { withBase } from '@/lib/base-path';
import type { ParentHomeState } from '@/lib/app-types';

export default function ParentHome() {
  const router = useRouter();
  const [state, setState] = useState<ParentHomeState | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [entering, setEntering] = useState('');

  const load = () => {
    fetch(withBase('/api/parent/home'), { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (!data.ok) {
          router.replace('/login');
          return;
        }
        setState(data as ParentHomeState);
      })
      .catch(() => router.replace('/login'));
  };

  useEffect(() => {
    let alive = true;
    fetch(withBase('/api/parent/home'), { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (!alive) return;
        if (!data.ok) {
          router.replace('/login');
          return;
        }
        setState(data as ParentHomeState);
      })
      .catch(() => {
        if (alive) router.replace('/login');
      });
    return () => {
      alive = false;
    };
  }, [router]);

  async function enterPreview(kidId: string) {
    if (entering) return;
    setEntering(kidId);
    try {
      const res = await fetch(withBase('/api/auth'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'preview-kid', memberId: kidId }),
      });
      const data = await res.json();
      if (data.ok) {
        router.push('/kid');
        return;
      }
    } catch {
      // 进入失败就留在家长中心
    }
    setEntering('');
  }

  if (!state) {
    return (
      <main className="px-4 pb-32 pt-10">
        <div className="mx-auto w-full max-w-[560px]">
          <div className="card flex items-center justify-center gap-3 p-10 text-sm font-bold text-[#9A7A5D]">
            <Spinner size={18} /> 正在打开家长中心…
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="px-4 pb-32 pt-6">
      <div className="mx-auto w-full max-w-[560px]">
        <header className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-black tracking-wide text-[#7E9A92]">家长中心</p>
            <h1 className="mt-1 text-[26px] font-black leading-tight">今天谁表现棒？</h1>
          </div>
          <div className="flex flex-col items-end gap-2">
            <span className="chip">🧑 {state.name}</span>
            <button type="button" className="chip" onClick={() => setPickOpen(true)}>
              👀 小朋友界面
            </button>
          </div>
        </header>

        {state.pending > 0 ? (
          <Link href="/parent/gifts" className="card mt-4 flex items-center gap-3 bg-[#FFF4E6] p-4">
            <span className="text-lg">🔔</span>
            <div className="flex-1">
              <p className="text-sm font-black">有 {state.pending} 个心愿兑换等你确认</p>
              <p className="text-xs text-[#A8621F]">孩子已经扣{state.point.name}了，东西给了吗？</p>
            </div>
            <span className="text-sm font-bold text-[#A8621F]">去处理 →</span>
          </Link>
        ) : null}

        <div className="mt-5 space-y-4">
          {state.kids.map((kid) => {
            const st = kid.stats;
            return (
              <section key={kid.id} className="card p-5">
                <div className="flex items-center gap-3">
                  <span className="avatar" style={{ background: `${kid.color}22` }}>
                    {kid.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-black">{kid.name}</p>
                    <p className="mt-0.5 text-xs text-[#9A7A5D]">
                      本周 +{st.week} · ⭐ 优+ {st.youjia} · 已花 {st.spent}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="num text-3xl font-black leading-none">{st.balance}</p>
                    <p className="mt-1 text-[11px] font-bold text-[#9A7A5D]">
                      当前 {state.point.emoji} {state.point.name}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex gap-2">
                  <QuickAdd
                    kid={{ id: kid.id, name: kid.name, emoji: kid.emoji, color: kid.color }}
                    rewards={state.rewards}
                    pointName={state.point.name}
                    pointEmoji={state.point.emoji}
                    onSaved={load}
                  />
                  <Link href={`/parent/records?kid=${kid.id}`} className="btn btn-plain h-12 px-4 text-sm">
                    明细
                  </Link>
                </div>
              </section>
            );
          })}
        </div>

        {state.kids.length === 0 ? (
          <div className="card mt-5 p-6 text-center">
            <div className="text-4xl">👶</div>
            <p className="mt-3 text-sm text-[#9A7A5D]">还没有小朋友</p>
            <Link href="/parent/settings" className="btn btn-accent mt-4 h-12 w-full">
              去添加小朋友
            </Link>
          </div>
        ) : null}

        {pickOpen ? (
          <div className="sheet-mask" onClick={() => !entering && setPickOpen(false)}>
            <div className="sheet" onClick={(e) => e.stopPropagation()}>
              <div className="sheet-bar" />
              <h2 className="text-lg font-black">进入小朋友界面</h2>
              <p className="mt-1 text-sm text-[#9A7A5D]">用孩子视角看看{state.point.name}和心愿，预览只读</p>
              <div className="mt-4 space-y-2">
                {state.kids.map((kid) => (
                  <button
                    key={kid.id}
                    type="button"
                    className="card flex w-full items-center gap-3 p-4 text-left active:scale-[0.98]"
                    onClick={() => enterPreview(kid.id)}
                    disabled={Boolean(entering)}
                  >
                    <span className="avatar" style={{ background: `${kid.color}22` }}>
                      {kid.emoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-black">{kid.name}</p>
                      <p className="mt-0.5 text-xs text-[#9A7A5D]">
                        {state.point.emoji} {kid.stats.balance} {state.point.name}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-[#0E8C7F]">
                      {entering === kid.id ? '进入中…' : '进入 →'}
                    </span>
                  </button>
                ))}
              </div>
              {state.kids.length === 0 ? (
                <p className="mt-4 text-center text-sm text-[#9A7A5D]">先去「设置 → 成员」添加小朋友</p>
              ) : null}
              <button
                type="button"
                className="mt-4 h-11 w-full text-sm font-bold text-[#9A7A5D]"
                onClick={() => setPickOpen(false)}
                disabled={Boolean(entering)}
              >
                关掉
              </button>
            </div>
          </div>
        ) : null}

        <section className="mt-7">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black">最新动态</h2>
            <Link href="/parent/records" className="text-xs font-bold text-[#0E8C7F]">
              全部 →
            </Link>
          </div>
          <div className="card mt-3 overflow-hidden">
            {state.recent.length === 0 ? (
              <p className="p-6 text-center text-sm text-[#9A7A5D]">还没有记录，点上面的「记一笔」开始吧</p>
            ) : (
              state.recent.map((r, i) => (
                <div key={r.id} className={`flex items-center gap-3 px-4 py-3 ${i > 0 ? 'border-t border-[#EAF2EF]' : ''}`}>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#F1F8F6] text-base">
                    {r.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-black">
                      {r.memberName} · {r.title}
                    </p>
                    <p className="text-xs text-[#9A7A5D]">{r.createdAt.slice(5, 16)}</p>
                  </div>
                  <span className={`num text-sm font-black ${r.amount > 0 ? 'text-[#2E9963]' : 'text-[#E2603F]'}`}>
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
