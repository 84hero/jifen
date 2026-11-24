'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import FamilyCodeForm from '@/components/FamilyCodeForm';
import Spinner from '@/components/Spinner';
import { withBase } from '@/lib/base-path';
import type { MeState } from '@/lib/app-types';

export default function EntryPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch(withBase('/api/me'), { cache: 'no-store' })
      .then((res) => res.json())
      .then((data: MeState & { ok?: boolean }) => {
        if (!alive) return;
        if (data.ok && data.session?.role === 'kid') {
          router.replace('/kid');
          return;
        }
        if (data.ok && data.session?.role === 'parent') {
          router.replace('/parent');
          return;
        }
        setReady(true);
      })
      .catch(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, [router]);

  if (!ready) {
    return (
      <main className="page-bg min-h-dvh px-5 pb-16 pt-10">
        <div className="mx-auto flex w-full max-w-[560px] items-center justify-center gap-2 pt-24 text-sm font-bold text-[#9A7A5D]">
          <Spinner size={18} /> 正在打开…
        </div>
      </main>
    );
  }

  return (
    <main className="page-bg min-h-dvh px-5 pb-16 pt-10">
      <div className="mx-auto w-full max-w-[560px]">
        <div className="flex items-center gap-2">
          <span className="text-2xl">⭐</span>
          <p className="text-sm font-black tracking-wide text-[#B08A66]">优+心愿罐</p>
        </div>

        <h1 className="mt-3 text-[30px] font-black leading-tight">
          打开我家的
          <br />
          心愿罐
        </h1>
        <p className="mt-2 text-sm text-[#9A7A5D]">用家人分享的链接进来，或直接输入 5 位家庭编码</p>

        <FamilyCodeForm />

        <div className="mt-8 space-y-3 text-center">
          <Link href="/login" className="block text-sm font-black text-[#A8621F]">
            家长登录 →
          </Link>
          <Link href="/setup" className="block text-xs font-bold text-[#B79B80]">
            还没有心愿罐？创建一个新的家庭
          </Link>
        </div>
      </div>
    </main>
  );
}
