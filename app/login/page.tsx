'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import ParentLogin from '@/components/ParentLogin';
import Spinner from '@/components/Spinner';
import { withBase } from '@/lib/base-path';
import type { FamilyEntry, MeState } from '@/lib/app-types';

type FamilyInfo = FamilyEntry['family'];

function LoginClient() {
  const router = useRouter();
  const params = useSearchParams();
  const code = (params.get('code') ?? '').trim();
  const [family, setFamily] = useState<FamilyInfo | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    async function load() {
      setReady(false);
      try {
        const me = (await (await fetch(withBase('/api/me'), { cache: 'no-store' })).json()) as MeState & {
          ok?: boolean;
        };
        if (!alive) return;
        if (me.ok && me.session?.role === 'parent') {
          router.replace('/parent');
          return;
        }
        let info: FamilyInfo | null = me.ok ? me.family : null;
        if (code) {
          const res = await fetch(withBase(`/api/entry?code=${encodeURIComponent(code)}`), { cache: 'no-store' });
          const data = (await res.json()) as FamilyEntry & { ok?: boolean };
          if (!alive) return;
          info = data.ok ? data.family : null;
        }
        setFamily(info);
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
  }, [code, router]);

  return (
    <main className="page-bg-parent min-h-dvh px-5 pb-16 pt-10">
      <div className="mx-auto w-full max-w-[560px]">
        <p className="text-sm font-black tracking-wide text-[#7E9A92]">家长中心</p>
        <h1 className="mt-1 text-[26px] font-black leading-tight">
          用手机号
          <br />
          和密码进入
        </h1>
        <p className="mt-2 text-sm text-[#9A7A5D]">不用输入家庭编码，手机号会自动对应到你的家庭。</p>

        {!ready ? (
          <div className="card mt-6 flex items-center justify-center gap-2 p-8 text-sm font-bold text-[#9A7A5D]">
            <Spinner size={16} /> 正在准备登录…
          </div>
        ) : (
          <ParentLogin code={family?.code} familyName={family?.name} />
        )}

        <div className="mt-6 flex flex-col items-center gap-3">
          {family ? (
            <Link href={`/reset?code=${family.code}`} className="text-sm font-black text-[#0E8C7F]">
              忘记密码？点这里找回
            </Link>
          ) : null}
          <Link href={family ? `/entry?code=${family.code}` : '/'} className="text-xs font-bold text-[#A8BDB5]">
            ← 回到孩子入口
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginClient />
    </Suspense>
  );
}
