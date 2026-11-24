'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import FamilyCodeForm from '@/components/FamilyCodeForm';
import KidPicker from '@/components/KidPicker';
import Spinner from '@/components/Spinner';
import { withBase } from '@/lib/base-path';
import type { FamilyEntry, MeState } from '@/lib/app-types';

function EntryClient() {
  const router = useRouter();
  const params = useSearchParams();
  const code = (params.get('code') ?? '').trim();
  const [entry, setEntry] = useState<FamilyEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let alive = true;
    async function load() {
      setLoading(true);
      setMissing(false);
      try {
        const meData = (await (await fetch(withBase('/api/me'), { cache: 'no-store' })).json()) as MeState & {
          ok?: boolean;
        };
        if (!code) {
          if (alive) {
            setEntry(null);
            setLoading(false);
          }
          return;
        }
        const res = await fetch(withBase(`/api/entry?code=${encodeURIComponent(code)}`), { cache: 'no-store' });
        const data = (await res.json()) as FamilyEntry & { ok?: boolean; message?: string };
        if (!alive) return;
        if (!data.ok) {
          setMissing(true);
          setLoading(false);
          return;
        }
        if (meData.ok && meData.session && meData.family?.code === data.family.code) {
          router.replace(meData.session.role === 'kid' ? '/kid' : '/parent');
          return;
        }
        setEntry(data);
        setLoading(false);
      } catch {
        if (alive) {
          setMissing(true);
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      alive = false;
    };
  }, [code, router]);

  if (loading) {
    return (
      <main className="page-bg min-h-dvh px-5 pb-16 pt-8">
        <div className="mx-auto flex w-full max-w-[560px] items-center justify-center gap-2 pt-24 text-sm font-bold text-[#9A7A5D]">
          <Spinner size={18} /> 正在打开…
        </div>
      </main>
    );
  }

  if (!code) {
    return (
      <main className="page-bg min-h-dvh px-5 pb-16 pt-10">
        <div className="mx-auto w-full max-w-[560px]">
          <div className="flex items-center gap-2">
            <span className="text-2xl">⭐</span>
            <p className="text-sm font-black tracking-wide text-[#B08A66]">优+心愿罐</p>
          </div>
          <h1 className="mt-3 text-[30px] font-black leading-tight">先输入家庭编码</h1>
          <p className="mt-2 text-sm text-[#9A7A5D]">编码在家人分享的链接里</p>
          <FamilyCodeForm />
          <Link href="/" className="mt-8 block text-center text-xs font-bold text-[#B79B80]">
            ← 回到首页
          </Link>
        </div>
      </main>
    );
  }

  if (missing || !entry) {
    return (
      <main className="page-bg min-h-dvh px-5 pb-16 pt-10">
        <div className="mx-auto w-full max-w-[560px] text-center">
          <div className="text-5xl">🙈</div>
          <h1 className="mt-4 text-[24px] font-black">没有找到这个家庭</h1>
          <p className="mt-2 text-sm text-[#9A7A5D]">编码可能抄错了，或者这个心愿罐还没创建</p>
          <Link href="/" className="btn btn-accent mt-6 h-12 w-full">
            回首页重新输入
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="page-bg min-h-dvh px-5 pb-16 pt-8">
      <div className="mx-auto w-full max-w-[560px]">
        <div className="flex items-center gap-2">
          <span className="text-2xl">⭐</span>
          <p className="text-sm font-black tracking-wide text-[#B08A66]">{entry.family.name}</p>
        </div>

        <h1 className="mt-3 text-[30px] font-black leading-tight">
          今天想看看
          <br />
          谁的{entry.family.pointName}？
        </h1>
        <p className="mt-2 text-sm text-[#9A7A5D]">点一下自己的头像就能进去</p>

        <div className="mt-6 grid grid-cols-2 gap-4">
          {entry.kids.map((kid) => (
            <KidPicker key={kid.id} kid={kid} code={entry.family.code} pointName={entry.family.pointName} />
          ))}
        </div>

        {entry.kids.length === 0 ? (
          <div className="card mt-6 p-6 text-center text-sm text-[#9A7A5D]">这个家还没有小朋友，让家长去添加吧</div>
        ) : null}

        <div className="mt-10 flex flex-col items-center gap-2">
          <Link href={`/login?code=${entry.family.code}`} className="text-sm font-black text-[#A8621F]">
            家长登录 →
          </Link>
          <p className="text-xs text-[#C0A78D]">孩子不需要密码，点头像直接看</p>
        </div>
      </div>
    </main>
  );
}

export default function FamilyEntryPage() {
  return (
    <Suspense fallback={null}>
      <EntryClient />
    </Suspense>
  );
}
