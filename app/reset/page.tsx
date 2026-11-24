'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import FamilyCodeForm from '@/components/FamilyCodeForm';
import ResetPasswordForm from '@/components/ResetPasswordForm';
import Spinner from '@/components/Spinner';
import { withBase } from '@/lib/base-path';
import { RESET_QUESTIONS } from '@/lib/reset-questions';
import type { FamilyEntry } from '@/lib/app-types';

function ResetClient() {
  const params = useSearchParams();
  const code = (params.get('code') ?? '').trim();
  const [family, setFamily] = useState<FamilyEntry['family'] | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    async function load() {
      if (!code) {
        setFamily(null);
        setReady(true);
        return;
      }
      setReady(false);
      try {
        const res = await fetch(withBase(`/api/entry?code=${encodeURIComponent(code)}`), { cache: 'no-store' });
        const data = (await res.json()) as FamilyEntry & { ok?: boolean };
        if (!alive) return;
        setFamily(data.ok ? data.family : null);
        setReady(true);
      } catch {
        if (alive) {
          setFamily(null);
          setReady(true);
        }
      }
    }
    load();
    return () => {
      alive = false;
    };
  }, [code]);

  return (
    <main className="page-bg-parent min-h-dvh px-5 pb-16 pt-10">
      <div className="mx-auto w-full max-w-[560px]">
        <p className="text-sm font-black tracking-wide text-[#7E9A92]">找回密码</p>
        <h1 className="mt-1 text-[26px] font-black leading-tight">选问题，填答案</h1>

        {!ready ? (
          <div className="card mt-6 flex items-center justify-center gap-2 p-8 text-sm font-bold text-[#9A7A5D]">
            <Spinner size={16} /> 正在加载…
          </div>
        ) : family && family.question ? (
          <>
            <p className="mt-2 text-sm text-[#9A7A5D]">{family.name}</p>
            <ResetPasswordForm code={family.code} questions={RESET_QUESTIONS} />
            <Link href={`/login?code=${family.code}`} className="mt-6 block text-center text-xs font-bold text-[#A8BDB5]">
              ← 回家长登录
            </Link>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm text-[#9A7A5D]">
              {code ? '没找到这个家庭，或它还没设置找回问题' : '先输入家庭编码'}
            </p>
            <FamilyCodeForm />
            <Link href="/" className="mt-8 block text-center text-xs font-bold text-[#A8BDB5]">
              ← 回到孩子入口
            </Link>
          </>
        )}
      </div>
    </main>
  );
}

export default function ResetPage() {
  return (
    <Suspense fallback={null}>
      <ResetClient />
    </Suspense>
  );
}
