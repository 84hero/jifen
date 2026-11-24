'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Spinner from '@/components/Spinner';
import { withBase } from '@/lib/base-path';
import type { KidState, RecordView } from '@/lib/app-types';

const FILTERS: { key: string; label: string; kind?: 'earn' | 'spend' }[] = [
  { key: 'all', label: '全部' },
  { key: 'earn', label: '获得的', kind: 'earn' },
  { key: 'spend', label: '花掉的', kind: 'spend' },
];

function dateLabel(date: string): string {
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  return `${month}月${day}日`;
}

export default function KidRecordsPage() {
  const router = useRouter();
  const [state, setState] = useState<KidState | null>(null);
  const [type, setType] = useState<'all' | 'earn' | 'spend'>('all');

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

  if (!state) {
    return (
      <main className="px-4 pb-32 pt-10">
        <div className="mx-auto w-full max-w-[560px]">
          <div className="card flex items-center justify-center gap-3 p-10 text-sm font-bold text-[#9A7A5D]">
            <Spinner size={18} /> 正在翻我的记录…
          </div>
        </div>
      </main>
    );
  }

  const rows = state.records.filter((r) => (type === 'earn' ? r.amount > 0 : type === 'spend' ? r.amount < 0 : true));
  const groups: { date: string; items: RecordView[] }[] = [];
  for (const row of rows) {
    const key = row.createdAt.slice(0, 10);
    const last = groups[groups.length - 1];
    if (last && last.date === key) last.items.push(row);
    else groups.push({ date: key, items: [row] });
  }

  return (
    <main className="px-4 pb-32 pt-2">
      <div className="mx-auto w-full max-w-[560px]">
        <h1 className="text-[26px] font-black leading-tight">我的记录</h1>
        <p className="mt-1 text-sm text-[#9A7A5D]">每一次努力都在这里</p>

        <div className="mt-4 flex gap-2">
          {FILTERS.map((f) => {
            const active = f.key === type;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setType(f.key as 'all' | 'earn' | 'spend')}
                className={`rounded-full px-4 py-2 text-sm font-black transition ${
                  active ? 'bg-white text-[var(--accent)] shadow' : 'bg-white/60 text-[#9A7A5D]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {groups.length === 0 ? (
          <div className="card mt-5 p-8 text-center">
            <div className="text-4xl">🌱</div>
            <p className="mt-3 text-sm text-[#9A7A5D]">这里还空空的，去挣第一个优+吧</p>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {groups.map((group) => (
              <section key={group.date}>
                <p className="mb-2 px-1 text-xs font-black text-[#B08A66]">{dateLabel(group.date)}</p>
                <div className="card overflow-hidden">
                  {group.items.map((r, i) => (
                    <div
                      key={r.id}
                      className={`flex items-center gap-3 px-4 py-3 ${i > 0 ? 'border-t border-[#F5EADB]' : ''}`}
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#FFF6EA] text-lg">
                        {r.emoji}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={`truncate text-sm font-black ${r.revokedAt ? 'text-[#B79B80] line-through' : ''}`}>
                          {r.title}
                        </p>
                        <p className="truncate text-xs text-[#9A7A5D]">
                          {r.createdAt.slice(11, 16)}
                          {r.note ? ` · ${r.note}` : ''}
                          {r.revokedAt ? ' · 已撤销' : ''}
                        </p>
                      </div>
                      <span
                        className={`num shrink-0 text-base font-black ${
                          r.revokedAt
                            ? 'text-[#C4A88C] line-through'
                            : r.amount > 0
                              ? 'text-[#2E9963]'
                              : 'text-[#E2603F]'
                        }`}
                      >
                        {r.amount > 0 ? '+' : ''}
                        {r.amount}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
