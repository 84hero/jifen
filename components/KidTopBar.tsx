'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { withBase } from '@/lib/base-path';
import { sfxSoft, warmUpAudio } from '@/lib/sfx';
import PointsBump from './PointsBump';

type KidView = { id?: string; name: string; emoji: string; color: string; week?: number };

export default function KidTopBar({
  kid,
  kids = [],
  preview = false,
}: {
  kid: KidView;
  kids?: KidView[];
  preview?: boolean;
}) {
  const router = useRouter();
  const [view, setView] = useState<KidView>(kid);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [switching, setSwitching] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const load = () => {
      fetch(withBase('/api/kid/state'), { cache: 'no-store' })
        .then((res) => res.json())
        .then((data) => {
          if (!alive || !data.ok) return;
          setView({
            id: data.kid.id ?? kid.id,
            name: data.kid.name,
            emoji: data.kid.emoji,
            color: data.kid.color,
            week: data.kid.week,
          });
        })
        .catch(() => {});
    };
    load();
    window.addEventListener('focus', load);
    window.addEventListener('fp:changed', load);
    return () => {
      alive = false;
      window.removeEventListener('focus', load);
      window.removeEventListener('fp:changed', load);
    };
  }, [kid.id]);

  function openSheet() {
    warmUpAudio();
    sfxSoft();
    setError('');
    setOpen(true);
  }

  async function switchTo(target: KidView) {
    if (busy || switching) return;
    if (!target.id) return;
    if (target.id === view.id) {
      setOpen(false);
      return;
    }

    setSwitching(target.id);
    setError('');
    try {
      const res = await fetch(withBase('/api/auth'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: preview ? 'preview-kid' : 'switch-kid',
          memberId: target.id,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.message ?? '切换失败，再试一次');
        setSwitching('');
        return;
      }
      // 重新加载当前孩子首页，让布局和页面数据都换成新选中的孩子
      window.location.reload();
    } catch {
      setError('网络不太好，再试一次');
      setSwitching('');
    }
  }

  async function exitPreview() {
    setBusy(true);
    try {
      await fetch(withBase('/api/auth'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'preview-exit' }),
      });
    } catch {
      // 网络失败也照样回家长中心
    }
    router.push('/parent');
  }

  const options = kids.length ? kids : [view];

  return (
    <>
      <header className="topbar">
        <button type="button" className="avatar-btn" onClick={openSheet} aria-label="切换小朋友">
          <span className="avatar" style={{ background: `${view.color}22` }}>
            {view.emoji}
          </span>
          <span className="avatar-badge" aria-hidden>
            ⇄
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold text-[#A28468]">你好呀</p>
          <p className="truncate text-[19px] font-black leading-tight">{view.name}</p>
        </div>
        {preview ? (
          <button type="button" className="chip" onClick={exitPreview} disabled={busy}>
            ← 家长中心
          </button>
        ) : typeof view.week === 'number' ? (
          <span className="chip num inline-flex items-center gap-0.5">
            🗓 本周 +
            <PointsBump value={view.week} badgeClassName="-top-4 left-full ml-1" />
          </span>
        ) : null}
      </header>

      {open ? (
        <div className="sheet-mask" onClick={() => !busy && !switching && setOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-bar" />
            <div className="flex items-center gap-3">
              <span className="avatar-lg" style={{ background: `${view.color}22` }}>
                {view.emoji}
              </span>
              <div>
                <p className="text-lg font-black">{preview ? '换个小朋友看看' : '切换小朋友'}</p>
                <p className="mt-0.5 text-sm text-[#9A7A5D]">
                  {preview ? '点一下直接切换预览，不用离开孩子界面' : '点一下直接切换，不用再回大厅'}
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              {options.map((item) => {
                const active = item.id === view.id;
                return (
                  <button
                    key={item.id ?? item.name}
                    type="button"
                    className="card flex w-full items-center gap-3 p-4 text-left active:scale-[0.98]"
                    onClick={() => switchTo(item)}
                    disabled={busy || Boolean(switching)}
                    style={active ? { borderColor: `${view.color}66` } : undefined}
                  >
                    <span className="avatar" style={{ background: `${item.color}22` }}>
                      {item.emoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-black">{item.name}</p>
                      <p className="mt-0.5 text-xs text-[#9A7A5D]">
                        {active ? '现在看的是这个孩子' : '点一下切换过去'}
                      </p>
                    </div>
                    <span className="text-sm font-bold" style={{ color: active ? '#A8621F' : '#0E8C7F' }}>
                      {switching === item.id ? '切换中…' : active ? '正在看' : '切换 →'}
                    </span>
                  </button>
                );
              })}
            </div>

            {error ? <p className="mt-3 text-sm font-bold text-[#E2603F]">{error}</p> : null}

            {preview ? (
              <button
                type="button"
                className="btn btn-plain mt-5 h-12 w-full text-sm font-black text-[#0E8C7F]"
                onClick={exitPreview}
                disabled={busy || Boolean(switching)}
              >
                {busy ? '正在返回…' : '返回家长中心'}
              </button>
            ) : null}

            <button
              type="button"
              className="mt-3 h-11 w-full text-sm font-bold text-[#9A7A5D]"
              onClick={() => setOpen(false)}
              disabled={busy || Boolean(switching)}
            >
              关掉
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
