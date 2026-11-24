'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import RevokeButton from '@/components/RevokeButton';
import Spinner from '@/components/Spinner';
import { withBase } from '@/lib/base-path';
import type { ParentRecordsState, RecordView } from '@/lib/app-types';

type RecordRow = RecordView & { memberName: string; kind: string; createdBy: string };

function dateLabel(date: string): string {
  return `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日`;
}

function RecordsClient() {
  const router = useRouter();
  const params = useSearchParams();
  const kidId = (params.get('kid') ?? '').trim();
  const [state, setState] = useState<ParentRecordsState | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const query = kidId ? `?kid=${encodeURIComponent(kidId)}` : '';
    fetch(withBase(`/api/parent/records${query}`), { cache: 'no-store' })
      .then((res) => res.json())
      .then((data: ParentRecordsState & { ok?: boolean }) => {
        if (!alive) return;
        if (!data.ok) {
          router.replace('/login');
          return;
        }
        setState(data);
        setLoading(false);
      })
      .catch(() => {
        if (alive) router.replace('/login');
      });
    return () => {
      alive = false;
    };
  }, [kidId, router]);

  if (loading || !state) {
    return (
      <main className="px-4 pb-32 pt-6">
        <div className="mx-auto flex w-full max-w-[560px] items-center justify-center gap-2 pt-20 text-sm font-bold text-[#9A7A5D]">
          <Spinner size={16} /> 正在加载记录…
        </div>
      </main>
    );
  }

  const groups: { date: string; items: RecordRow[] }[] = [];
  for (const row of state.records) {
    const key = row.createdAt.slice(0, 10);
    const last = groups[groups.length - 1];
    if (last && last.date === key) last.items.push(row);
    else groups.push({ date: key, items: [row] });
  }

  return (
    <main className="px-4 pb-32 pt-6">
      <div className="mx-auto w-full max-w-[560px]">
        <h1 className="text-[26px] font-black leading-tight">
          {state.family.pointEmoji} {state.family.pointName}明细
        </h1>
        <p className="mt-1 text-sm text-[#9A7A5D]">全部加减都有记录，误点了可以撤销</p>

        <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
          <Link
            href="/parent/records"
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-black ${
              !kidId ? 'bg-white text-[#0E8C7F] shadow' : 'bg-white/60 text-[#9A7A5D]'
            }`}
          >
            全部
          </Link>
          {state.kids.map((k) => (
            <Link
              key={k.id}
              href={`/parent/records?kid=${k.id}`}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-black ${
                kidId === k.id ? 'bg-white text-[#0E8C7F] shadow' : 'bg-white/60 text-[#9A7A5D]'
              }`}
            >
              {k.emoji} {k.name}
            </Link>
          ))}
        </div>

        {groups.length === 0 ? (
          <div className="card mt-5 p-8 text-center text-sm text-[#9A7A5D]">这段时间还没有记录</div>
        ) : (
          <div className="mt-5 space-y-5">
            {groups.map((group) => (
              <section key={group.date}>
                <p className="mb-2 px-1 text-xs font-black text-[#8FA8A1]">{dateLabel(group.date)}</p>
                <div className="card overflow-hidden">
                  {group.items.map((r, i) => (
                    <div
                      key={r.id}
                      className={`flex items-start gap-3 px-4 py-3 ${i > 0 ? 'border-t border-[#EAF2EF]' : ''}`}
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#F1F8F6] text-base">
                        {r.emoji}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm font-black ${r.revokedAt ? 'text-[#B79B80] line-through' : ''}`}>
                          {kidId ? r.title : `${r.memberName} · ${r.title}`}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-[#9A7A5D]">
                          {r.createdAt.slice(11, 16)}
                          {r.note ? ` · ${r.note}` : ''}
                          {r.revokedAt ? ' · 已撤销' : ''}
                          {r.kind === 'reward' || r.kind === 'deduct' ? ` · ${r.createdBy}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span
                          className={`num text-sm font-black ${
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
                        {!r.revokedAt && (r.kind === 'reward' || r.kind === 'deduct' || r.kind === 'adjust') ? (
                          <RevokeButton recordId={r.id} />
                        ) : null}
                      </div>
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

export default function ParentRecordsPage() {
  return (
    <Suspense fallback={null}>
      <RecordsClient />
    </Suspense>
  );
}
