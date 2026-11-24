'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import AddToHome from '@/components/AddToHome';
import AuthButton from '@/components/AuthButton';
import ParentPinCard from '@/components/ParentPinCard';
import ParentsAdmin from '@/components/ParentsAdmin';
import PointNameCard from '@/components/PointNameCard';
import RewardsAdmin from '@/components/RewardsAdmin';
import SecurityCard from '@/components/SecurityCard';
import SettingsClient from '@/components/SettingsClient';
import SettingsTabs from '@/components/SettingsTabs';
import SoundToggle from '@/components/SoundToggle';
import Spinner from '@/components/Spinner';
import VersionTag from '@/components/VersionTag';
import { withBase } from '@/lib/base-path';
import type { ParentSettingsState } from '@/lib/app-types';

export default function ParentSettingsPage() {
  const router = useRouter();
  const [state, setState] = useState<ParentSettingsState | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(withBase('/api/parent/settings'), { cache: 'no-store' })
      .then((res) => res.json())
      .then((data: ParentSettingsState & { ok?: boolean }) => {
        if (!alive) return;
        if (!data.ok) {
          router.replace('/login');
          return;
        }
        setState(data);
      })
      .catch(() => {
        if (alive) router.replace('/login');
      });
    return () => {
      alive = false;
    };
  }, [router]);

  if (!state) {
    return (
      <main className="px-4 pb-32 pt-6">
        <div className="mx-auto flex w-full max-w-[560px] items-center justify-center gap-2 pt-20 text-sm font-bold text-[#9A7A5D]">
          <Spinner size={16} /> 正在加载设置…
        </div>
      </main>
    );
  }

  const family = state.family;
  const me = state.me;

  return (
    <main className="px-4 pb-32 pt-6">
      <div className="mx-auto w-full max-w-[560px]">
        <header>
          <h1 className="text-[26px] font-black leading-tight">设置</h1>
          <p className="mt-1 text-sm text-[#9A7A5D]">家庭、成员、密码和数据都在这儿</p>
        </header>

        <div className="mt-4">
          <SettingsTabs
            sections={{
              family: (
                <>
                  <AddToHome code={family.code} familyName={family.name} />
                  {state.isOwner ? (
                    <PointNameCard initialName={family.pointName} initialEmoji={family.pointEmoji} />
                  ) : null}
                  <section className="card p-5">
                    <h2 className="text-base font-black">孩子端的声音</h2>
                    <p className="mt-1 text-xs text-[#9A7A5D]">在这台设备上控制孩子的音效和语音播报，家长中心本身不发声</p>
                    <div className="mt-2">
                      <SoundToggle pointName={family.pointName} />
                    </div>
                  </section>
                </>
              ),
              members: (
                <>
                  <SettingsClient
                    members={state.members}
                    meId={me?.id ?? ''}
                    isOwner={state.isOwner}
                    pointName={family.pointName}
                  />
                  <ParentsAdmin parents={state.parents} meId={me?.id ?? ''} isOwner={state.isOwner} />
                </>
              ),
              rewards: (
                <RewardsAdmin
                  items={state.rewards}
                  pointName={family.pointName}
                  pointEmoji={family.pointEmoji}
                />
              ),
              security: (
                <>
                  <ParentPinCard hasPassword={Boolean(me?.hasPassword)} />
                  {state.isOwner ? <SecurityCard question={family.question} pointName={family.pointName} /> : null}
                  <section className="card p-5">
                    <h2 className="text-base font-black">退出登录</h2>
                    <p className="mt-1 text-xs text-[#9A7A5D]">退出后要重新输入手机号和密码才能进家长中心</p>
                    <AuthButton
                      mode="logout"
                      label="退出登录"
                      className="btn btn-plain mt-3 h-12 w-full text-sm"
                    />
                  </section>
                </>
              ),
              about: (
                <section className="card p-5">
                  <h2 className="text-base font-black">关于优+心愿罐</h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#6F5848]">
                    把每一次优+存进心愿罐：家长记录{family.pointName}，小朋友随时看余额，攒够了换心愿。
                  </p>
                  <VersionTag className="mt-4" />
                </section>
              ),
            }}
          />
        </div>
      </div>
    </main>
  );
}
