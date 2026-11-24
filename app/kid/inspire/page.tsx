'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import Spinner from '@/components/Spinner';
import { withBase } from '@/lib/base-path';
import { isVoiceOn, sfxSoft, speak, stopSpeaking, warmUpAudio } from '@/lib/sfx';
import type { KidState, RewardView } from '@/lib/app-types';

export default function KidInspirePage() {
  const router = useRouter();
  const [state, setState] = useState<KidState | null>(null);
  const [speakingId, setSpeakingId] = useState('');
  const [hint, setHint] = useState('');
  const timer = useRef<number | null>(null);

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

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
      stopSpeaking();
    };
  }, []);

  function read(item: RewardView) {
    setHint('');
    if (state?.preview) {
      setHint('家长预览模式不播放声音，孩子登录后就能点着听啦');
      return;
    }
    warmUpAudio();
    if (!isVoiceOn()) {
      setHint('语音关掉啦，请爸爸妈妈在家长中心打开语音播报');
      return;
    }

    if (timer.current) window.clearTimeout(timer.current);
    sfxSoft();
    setSpeakingId(item.id);
    speak(`${item.name}，奖励 ${item.points} ${state?.family.pointName ?? '积分'}。做到了，就请爸爸妈妈记一笔。`);
    timer.current = window.setTimeout(() => setSpeakingId(''), 2600);
  }

  if (!state) {
    return (
      <main className="px-4 pb-32 pt-10">
        <div className="mx-auto w-full max-w-[560px]">
          <div className="card flex items-center justify-center gap-3 p-10 text-sm font-bold text-[#9A7A5D]">
            <Spinner size={18} /> 正在打开激励清单…
          </div>
        </div>
      </main>
    );
  }

  const rewards = state.rewards ?? [];
  const preview = Boolean(state.preview);

  return (
    <main className="px-4 pb-32 pt-2">
      <div className="mx-auto w-full max-w-[560px]">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className="text-[26px] font-black leading-tight">激励清单</h1>
            <p className="mt-1 text-sm text-[#9A7A5D]">做到一件，就请爸爸妈妈记一笔</p>
          </div>
          <span className="chip shrink-0 text-xs">{rewards.length} 个</span>
        </div>

        <section className="mt-4 rounded-[22px] bg-[#FFF3E2] p-4 text-sm font-bold text-[#8A6139]">
          <div className="flex items-center gap-2">
            <span className="text-lg">🔊</span>
            <span>点一下卡片，我会读给你听</span>
          </div>
          <p className="mt-1 pl-7 text-xs font-normal text-[#A98666]">奖励由爸爸妈妈确认后记{state.family.pointName}</p>
        </section>

        {preview ? (
          <p className="mt-3 rounded-2xl bg-white/70 px-4 py-3 text-xs font-bold text-[#A98666]">
            家长预览模式不播放声音，孩子登录后可以点着听。
          </p>
        ) : null}

        {hint ? <p className="mt-3 px-1 text-sm font-bold text-[#E2603F]">{hint}</p> : null}

        {rewards.length === 0 ? (
          <div className="card mt-5 p-8 text-center">
            <div className="text-4xl">🌟</div>
            <p className="mt-3 text-sm font-bold text-[#9A7A5D]">还没有激励项目</p>
            <p className="mt-1 text-xs text-[#B08A66]">请爸爸妈妈在家长中心的「奖励」里添加</p>
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            {rewards.map((item) => {
              const active = speakingId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => read(item)}
                  className={`card flex w-full items-center gap-3 p-4 text-left transition active:scale-[0.98] ${
                    active ? 'ring-2 ring-[#FFB56B]' : ''
                  }`}
                >
                  <span
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-2xl"
                    style={{ background: `${state.kid.color}22` }}
                  >
                    {item.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[16px] font-black">{item.name}</p>
                    <p className="mt-0.5 text-xs font-bold text-[#9A7A5D]">
                      奖励 <span className="num text-[#2E9963]">+{item.points}</span> {state.family.pointEmoji} {state.family.pointName}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-3 py-2 text-xs font-black ${
                      active ? 'bg-[#FFF2E2] text-[#A8621F]' : 'bg-[#FFF6EA] text-[#A8621F]'
                    }`}
                  >
                    {active ? '正在读…' : '🔊 听'}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <p className="mt-6 text-center text-xs text-[#C0A78D]">每一件小事，都算数 ❤️</p>
      </div>
    </main>
  );
}
