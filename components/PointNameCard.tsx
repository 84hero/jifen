'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Spinner from './Spinner';
import { withBase } from '@/lib/base-path';
import { POINT_EMOJI_INPUT_MAX, POINT_EMOJI_PRESETS, POINT_NAME_MAX, charCount, graphemeCount } from '@/lib/point-meta';

export default function PointNameCard({
  initialName,
  initialEmoji,
}: {
  initialName: string;
  initialEmoji: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [emoji, setEmoji] = useState(initialEmoji);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');

  async function save() {
    if (busy) return;
    setError('');
    setSaved('');

    const pointName = name.trim();
    const pointEmoji = emoji.trim();
    if (!pointName) return setError('给这个名称起个名');
    if (charCount(pointName) > POINT_NAME_MAX) return setError(`最多 ${POINT_NAME_MAX} 个字`);
    if (!pointEmoji) return setError('选一个图标');
    if (graphemeCount(pointEmoji) > 1) return setError('图标只能选一个 emoji，粘贴时别带上别的字');

    setBusy(true);
    try {
      const res = await fetch(withBase('/api/family/points'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pointName, pointEmoji }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.message ?? '没保存上，再试一次');
        return;
      }
      setName(data.pointName);
      setEmoji(data.pointEmoji);
      setSaved(`已经改成「${data.pointEmoji} ${data.pointName}」，孩子端也会同步`);
      router.refresh();
    } catch {
      setError('网络不太好，再试一次');
    } finally {
      setBusy(false);
    }
  }

  const nameLength = charCount(name.trim());

  return (
    <section className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-black">积分单位</h2>
          <p className="mt-1 text-xs text-[#9A7A5D]">名称最多 4 个字，孩子端统一显示，比如「💎 钻石」</p>
        </div>
        <span className="chip shrink-0 text-[11px]">{emoji || '·'} {name || '积分'}</span>
      </div>

      <label className="mt-4 block text-sm font-bold">叫什么</label>
      <div className="mt-2 flex items-center gap-2">
        <input
          className="input flex-1"
          maxLength={POINT_NAME_MAX}
          placeholder="积分 / 钻石 / 金币"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
            setSaved('');
          }}
        />
        <span className={`shrink-0 text-xs font-bold ${nameLength > POINT_NAME_MAX ? 'text-[#E2603F]' : 'text-[#B08A66]'}`}>
          {nameLength}/{POINT_NAME_MAX}
        </span>
      </div>

      <label className="mt-4 block text-sm font-bold">用什么图标</label>
      <div className="mt-2 flex items-center gap-2">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#FFF2E2] text-2xl">
          {emoji || '·'}
        </span>
        <input
          className="input h-12 min-w-0 flex-1 text-center text-xl"
          maxLength={POINT_EMOJI_INPUT_MAX}
          placeholder="点下面选，或直接粘贴 emoji"
          value={emoji}
          onChange={(e) => {
            setEmoji(e.target.value);
            setError('');
            setSaved('');
          }}
        />
      </div>

      <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
        {POINT_EMOJI_PRESETS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => {
              setEmoji(item);
              setError('');
              setSaved('');
            }}
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xl ${
              emoji === item ? 'bg-[#FFE3C4] ring-2 ring-[#FFB56B]' : 'bg-[#FFF6EA]'
            }`}
            aria-label={`选择图标 ${item}`}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="mt-4 rounded-2xl bg-[#FAF3E9] p-4">
        <p className="text-[11px] font-bold text-[#B08A66]">孩子端预览</p>
        <div className="mt-2 flex items-center gap-3">
          <span className="text-2xl">{emoji || '·'}</span>
          <p className="text-sm font-black">
            我的{name.trim() || '积分'} <span className="num ml-1 text-[#2E9963]">+3</span>
          </p>
        </div>
        <p className="mt-1 text-xs text-[#9A7A5D]">奖励、余额和心愿价格都会用这个名称和图标</p>
      </div>

      {error ? <p className="mt-3 text-sm font-bold text-[#E2603F]">{error}</p> : null}
      {saved ? <p className="mt-3 text-sm font-bold text-[#2E9963]">{saved}</p> : null}

      <button type="button" onClick={save} disabled={busy} className="btn btn-accent mt-4 h-12 w-full">
        {busy ? (
          <span className="inline-flex items-center gap-2">
            <Spinner size={16} light /> 正在保存…
          </span>
        ) : (
          '保存名称和图标'
        )}
      </button>
    </section>
  );
}
