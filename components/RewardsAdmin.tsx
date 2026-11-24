'use client';

import { useMemo, useState } from 'react';
import Spinner from './Spinner';
import { withBase } from '@/lib/base-path';
import { REWARD_PRESET_CATEGORIES } from '@/lib/reward-presets';
import { sayMessage, sfxCoin, speak } from '@/lib/sfx';

type Item = { id: string; name: string; emoji: string; points: number };

const EMOJIS = ['⭐', '✅', '📖', '🧹', '🎹', '🏆', '🎨', '🏃', '🧩', '🍀'];

type Draft = { id: string | null; name: string; emoji: string; points: string };

export default function RewardsAdmin({
  items,
  pointName = '积分',
  pointEmoji = '💰',
}: {
  items: Item[];
  pointName?: string;
  pointEmoji?: string;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [rows, setRows] = useState<Item[]>(items);
  const [presetCat, setPresetCat] = useState(REWARD_PRESET_CATEGORIES[0].key);
  const [busyPreset, setBusyPreset] = useState<string | null>(null);

  const addedNames = useMemo(() => new Set(rows.map((i) => i.name)), [rows]);
  const currentPreset = REWARD_PRESET_CATEGORIES.find((c) => c.key === presetCat) ?? REWARD_PRESET_CATEGORIES[0];

  async function addPresets(keys: string[]) {
    if (busyPreset || keys.length === 0) return;
    setBusyPreset(keys.length === 1 ? keys[0] : 'all');
    try {
      const res = await fetch(withBase('/api/rewards/presets'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keys }),
      });
      const data = await res.json();
      if (!data.ok) {
        const msg = data.message ?? '添加失败';
        flash(msg);
        sayMessage(msg);
        return;
      }
      const msg = data.added > 0 ? `加好 ${data.added} 个啦` : '这些都已经加过啦';
      if (Array.isArray(data.items) && data.items.length > 0) {
        setRows((prev) => [...prev, ...(data.items as Item[])]);
      }
      flash(msg);
      if (data.added > 0) {
        sfxCoin();
        speak(`已经添加${data.added}个激励项目`);
      }
    } catch {
      flash('网络不太好，再试一次');
      sayMessage('网络不太好，再试一次');
    } finally {
      setBusyPreset(null);
    }
  }

  function flash(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2200);
  }

  async function save() {
    if (!draft || busyKey) return;
    setError('');
    const name = draft.name.trim();
    if (!name) return setError('给选项起个名字');
    const points = Number(draft.points);
    if (!Number.isFinite(points) || points < 1 || points > 999) return setError(`${pointName}要在 1-999 之间`);

    setBusyKey('save');
    try {
      const res = await fetch(withBase('/api/rewards'), {
        method: draft.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: draft.id ?? undefined,
          name,
          emoji: draft.emoji,
          points,
          isCommon: true,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        const msg = data.message ?? '保存失败';
        sayMessage(msg);
        setError(msg);
        return;
      }
      const item = data.item as Item;
      if (draft.id) {
        setRows((prev) => prev.map((r) => (r.id === draft.id ? { ...r, name, emoji: draft.emoji, points } : r)));
      } else if (item?.id) {
        setRows((prev) => [...prev, item]);
      }
      setDraft(null);
      flash(draft.id ? '已更新' : '已添加');
      sfxCoin();
      speak(draft.id ? '选项已经更新' : '新选项已经加好');
    } catch {
      setError('网络不太好，再试一次');
      sayMessage('网络不太好，再试一次');
    } finally {
      setBusyKey(null);
    }
  }

  async function remove(id: string) {
    if (busyKey) return;
    setBusyKey(`del-${id}`);
    try {
      const res = await fetch(withBase(`/api/rewards?id=${id}`), { method: 'DELETE' });
      const data = await res.json();
      if (!data.ok) {
        const msg = data.message ?? '删除失败';
        flash(msg);
        sayMessage(msg);
        return;
      }
      const msg = data.archived ? '这个选项有历史记录，已改为不显示' : '已删除';
      setRows((prev) => prev.filter((r) => r.id !== id));
      flash(msg);
      speak(msg);
    } catch {
      flash('网络不太好，再试一次');
    } finally {
      setBusyKey(null);
      setConfirmDel(null);
    }
  }

  return (
    <>
      <section className="card p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-black">灵感库</h2>
            <p className="mt-1 text-xs text-[#9A7A5D]">按分类挑，点一下就能加进家里</p>
          </div>
          <span className="chip text-[11px]">平台预设</span>
        </div>

        <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
          {REWARD_PRESET_CATEGORIES.map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => setPresetCat(cat.key)}
              className={`shrink-0 rounded-full px-3 py-2 text-xs font-black transition ${
                cat.key === presetCat ? 'bg-[#FFE3C4] text-[#A8621F]' : 'bg-[#FFF6EA] text-[#9A7A5D]'
              }`}
            >
              {cat.emoji} {cat.name}
            </button>
          ))}
        </div>

        <div className="mt-2 divide-y divide-[#F5EADB]">
          {currentPreset.items.map((p) => {
            const added = addedNames.has(p.name);
            const busy = busyPreset === p.key;
            return (
              <div key={p.key} className="flex items-center gap-3 py-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#FFF4E6] text-lg">
                  {p.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-black">{p.name}</p>
                  <p className="text-xs text-[#9A7A5D]">一次 {p.points} {pointName}</p>
                </div>
                <button
                  type="button"
                  disabled={added || busyPreset !== null}
                  onClick={() => addPresets([p.key])}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-black ${
                    added ? 'bg-[#F3EDE4] text-[#B7A48F]' : 'bg-[#FFF2E2] text-[#A8621F]'
                  }`}
                >
                  {busy ? <Spinner size={11} /> : added ? '已添加' : '＋ 添加'}
                </button>
              </div>
            );
          })}
        </div>

        {(() => {
          const rest = currentPreset.items.filter((p) => !addedNames.has(p.name)).length;
          return (
            <button
              type="button"
              disabled={rest === 0 || busyPreset !== null}
              onClick={() => addPresets(currentPreset.items.filter((p) => !addedNames.has(p.name)).map((p) => p.key))}
              className={`btn mt-3 h-10 w-full text-sm ${rest === 0 ? 'btn-plain' : 'btn-ghost'}`}
            >
              {busyPreset === 'all' ? '正在添加…' : rest === 0 ? '这一类都加过了' : `＋ 把${currentPreset.name}都加上（${rest}）`}
            </button>
          );
        })()}
      </section>

      <section className="card p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-black">怎么获得{pointName}</h2>
            <p className="mt-1 text-xs text-[#9A7A5D]">记一笔时可以直接选这些选项</p>
          </div>
          <button
            type="button"
            className="btn btn-ghost px-4 py-2 text-sm"
            onClick={() => {
              setError('');
              setDraft({ id: null, name: '', emoji: '⭐', points: '1' });
            }}
          >
            ＋ 新选项
          </button>
        </div>

        <div className="mt-4 divide-y divide-[#F5EADB]">
          {rows.length === 0 ? (
            <p className="py-4 text-center text-sm text-[#9A7A5D]">还没有选项，先加一个「优+」吧</p>
          ) : (
            rows.map((it) => (
              <div key={it.id} className="flex items-center gap-3 py-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#FFF4E6] text-xl">
                  {it.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-black">{it.name}</p>
                  <p className="text-xs text-[#9A7A5D]">{it.points} {pointName}</p>
                </div>
                <button
                  type="button"
                  className="text-xs font-bold text-[#A8621F]"
                  onClick={() => {
                    setError('');
                    setDraft({ id: it.id, name: it.name, emoji: it.emoji, points: String(it.points) });
                  }}
                >
                  编辑
                </button>
                {confirmDel === it.id ? (
                  <span className="flex gap-2">
                    <button
                      type="button"
                      className="text-xs font-bold text-[#E2603F]"
                      onClick={() => remove(it.id)}
                      disabled={busyKey === `del-${it.id}`}
                    >
                      {busyKey === `del-${it.id}` ? (
                        <span className="inline-flex items-center gap-1">
                          <Spinner size={11} /> 删除中
                        </span>
                      ) : (
                        '确认'
                      )}
                    </button>
                    <button type="button" className="text-xs text-[#9A7A5D]" onClick={() => setConfirmDel(null)}>
                      算了
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    className="text-xs font-bold text-[#C4A88C]"
                    onClick={() => setConfirmDel(it.id)}
                  >
                    删除
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {draft ? (
        <div className="sheet-mask" onClick={() => !busyKey && setDraft(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-bar" />
            <h3 className="text-lg font-black">{draft.id ? '编辑选项' : `新增获取${pointName}的选项`}</h3>

            <label className="mt-4 block text-sm font-bold">名字</label>
            <input
              className="input mt-2"
              maxLength={12}
              placeholder="比如：主动读书"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />

            <p className="mt-3 text-sm font-bold">一次给多少{pointName}</p>
            <div className="mt-2 flex items-center gap-2">
              <input
                className="input h-11 w-24 text-center text-lg font-black"
                inputMode="numeric"
                value={draft.points}
                onChange={(e) => setDraft({ ...draft, points: e.target.value.replace(/\D/g, '').slice(0, 3) })}
              />
              <span className="text-sm font-bold text-[#9A7A5D]">{pointEmoji} {pointName}</span>
            </div>

            <p className="mt-3 text-sm font-bold">图标</p>
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setDraft({ ...draft, emoji: e })}
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xl ${
                    draft.emoji === e ? 'bg-[#FFE3C4] ring-2 ring-[#FFB56B]' : 'bg-[#FFF6EA]'
                  }`}
                >
                  {e}
                </button>
              ))}
            </div>

            {error ? <p className="mt-3 text-sm font-bold text-[#E2603F]">{error}</p> : null}

            <button type="button" onClick={save} disabled={busyKey !== null} className="btn btn-accent mt-4 h-12 w-full">
              {busyKey === 'save' ? (
                <span className="inline-flex items-center gap-2">
                  <Spinner size={16} light /> 正在保存…
                </span>
              ) : (
                '保存'
              )}
            </button>
            <button
              type="button"
              onClick={() => setDraft(null)}
              disabled={busyKey !== null}
              className="btn btn-plain mt-2 h-11 w-full"
            >
              算了
            </button>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div className="fixed left-1/2 top-6 z-[70] -translate-x-1/2 rounded-full bg-[#3A2A1C] px-4 py-2 text-sm font-bold text-white shadow-lg">
          {toast}
        </div>
      ) : null}
    </>
  );
}
