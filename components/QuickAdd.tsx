'use client';

import { useState } from 'react';
import Spinner from './Spinner';
import { withBase } from '@/lib/base-path';
import { sfxCoin, sfxSoft, sayMessage, speak } from '@/lib/sfx';

type Reward = { id: string; name: string; emoji: string; points: number };
type Kid = { id: string; name: string; emoji: string; color: string };

export default function QuickAdd({
  kid,
  rewards,
  pointName = '积分',
  pointEmoji = '💰',
  onSaved,
}: {
  kid: Kid;
  rewards: Reward[];
  pointName?: string;
  pointEmoji?: string;
  onSaved?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'add' | 'deduct'>('add');
  const [itemId, setItemId] = useState<string | null>(rewards[0]?.id ?? null);
  const [count, setCount] = useState(1);
  const [amount, setAmount] = useState(1);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const [items, setItems] = useState<Reward[]>(rewards);
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPoints, setNewPoints] = useState('1');
  const [newEmoji, setNewEmoji] = useState('⭐');
  const [newBusy, setNewBusy] = useState(false);
  const [newErr, setNewErr] = useState('');

  const selected = items.find((r) => r.id === itemId) ?? null;

  async function createOption() {
    if (newBusy) return;
    setNewErr('');
    const name = newName.trim();
    const points = Number(newPoints);
    if (!name) return setNewErr('给选项起个名字');
    if (!Number.isFinite(points) || points < 1 || points > 999) return setNewErr(`${pointName}要在 1-999 之间`);

    setNewBusy(true);
    try {
      const res = await fetch(withBase('/api/rewards'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, emoji: newEmoji, points, isCommon: true }),
      });
      const data = await res.json();
      if (!data.ok) {
        const msg = data.message ?? '没加上，再试一次';
        sayMessage(msg);
        setNewErr(msg);
        return;
      }
      const item = data.item as Reward;
      setItems((prev) => [...prev, item]);
      setItemId(item.id);
      setNewOpen(false);
      setNewName('');
      setNewPoints('1');
      setNewEmoji('⭐');
      speak('新选项加好了');
    } catch {
      setNewErr('网络不太好，再试一次');
      sayMessage('网络不太好，再试一次');
    } finally {
      setNewBusy(false);
    }
  }

  function close() {
    if (busy) return;
    setOpen(false);
    setError('');
    setDone(null);
    setNewOpen(false);
    setNewErr('');
  }

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(withBase('/api/points'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kidId: kid.id, mode, itemId, count, amount, note }),
      });
      const data = await res.json();
      setBusy(false);
      if (!data.ok) {
        const msg = data.message ?? '没记上，再试一次';
        sfxSoft();
        sayMessage(msg);
        setError(msg);
        return;
      }
      setDone(data.amount > 0 ? `+${data.amount}` : `${data.amount}`);
      if (data.amount > 0) sfxCoin();
      else sfxSoft();
      speak(
        data.amount > 0
          ? `记好了，${kid.name}加 ${data.amount} ${pointName}`
          : `记好了，${kid.name}扣 ${Math.abs(Number(data.amount))} ${pointName}`,
      );
      onSaved?.();
      window.setTimeout(() => {
        setDone(null);
        setOpen(false);
        setCount(1);
        setAmount(1);
        setNote('');
      }, 1200);
    } catch {
      setBusy(false);
      setError('网络不太好，再试一次');
      sayMessage('网络不太好，再试一次');
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn btn-accent h-12 flex-1 text-base"
        style={{ ['--accent' as string]: kid.color } as React.CSSProperties}
      >
        ＋ 记一笔
      </button>

      {open ? (
        <div className="sheet-mask" onClick={close}>
          <div
            className="sheet"
            onClick={(e) => e.stopPropagation()}
            style={{ ['--accent' as string]: kid.color } as React.CSSProperties}
          >
            <div className="sheet-bar" />

            {done ? (
              <div className="py-10 text-center animate-pop">
                <div className="text-[64px] leading-none">{done.startsWith('+') ? pointEmoji : '💧'}</div>
                <div className="num mt-3 text-4xl font-black">{done}</div>
                <p className="mt-2 text-sm text-[#9A7A5D]">已经记到 {kid.name} 的账上了</p>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <span className="avatar">{kid.emoji}</span>
                  <div>
                    <p className="text-xs text-[#9A7A5D]">记给</p>
                    <p className="text-lg font-black">{kid.name}</p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-1 rounded-full bg-[#FFF2E2] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('add');
                      setError('');
                    }}
                    className={`h-10 rounded-full text-sm font-black transition ${
                      mode === 'add' ? 'bg-white text-[#A8621F] shadow' : 'text-[#B79B80]'
                    }`}
                  >
                    ＋ 加{pointName}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('deduct');
                      setError('');
                    }}
                    className={`h-10 rounded-full text-sm font-black transition ${
                      mode === 'deduct' ? 'bg-white text-[#E2603F] shadow' : 'text-[#B79B80]'
                    }`}
                  >
                    － 扣{pointName}
                  </button>
                </div>

                {mode === 'add' ? (
                  <>
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      {items.map((r) => {
                        const active = r.id === itemId;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => setItemId(r.id)}
                            className={`rounded-2xl border-2 p-3 text-left transition active:scale-[0.97] ${
                              active
                                ? 'border-[var(--accent)] bg-[#FFF8EE]'
                                : 'border-transparent bg-[#FAF3E9]'
                            }`}
                          >
                            <div className="text-[26px] leading-none">{r.emoji}</div>
                            <div className="mt-2 text-sm font-black leading-tight">{r.name}</div>
                            <div className="mt-0.5 text-xs text-[#9A7A5D]">{r.points} {pointName}</div>
                          </button>
                        );
                      })}
                    </div>

                    {newOpen ? (
                      <div className="mt-2 rounded-2xl border-2 border-dashed border-[#F0DCC4] bg-[#FFF8F0] p-3">
                        <div className="flex gap-2">
                          <input
                            className="input h-10 flex-1 text-sm"
                            placeholder="选项名字，比如 主动读书"
                            maxLength={12}
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                          />
                          <input
                            className="input h-10 w-20 text-center text-sm font-black"
                            inputMode="numeric"
                            value={newPoints}
                            onChange={(e) => setNewPoints(e.target.value.replace(/\D/g, '').slice(0, 3))}
                          />
                        </div>
                        <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
                          {['⭐', '✅', '📖', '🧹', '🎨', '🏃', '🧩', '🍀'].map((e) => (
                            <button
                              key={e}
                              type="button"
                              onClick={() => setNewEmoji(e)}
                              className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-lg ${
                                newEmoji === e ? 'bg-[#FFE3C4] ring-2 ring-[#FFB56B]' : 'bg-white'
                              }`}
                            >
                              {e}
                            </button>
                          ))}
                        </div>
                        {newErr ? <p className="mt-2 text-sm font-bold text-[#E2603F]">{newErr}</p> : null}
                        <div className="mt-2 flex gap-2">
                          <button
                            type="button"
                            onClick={createOption}
                            disabled={newBusy}
                            className="btn btn-accent h-10 flex-1 text-sm"
                          >
                            {newBusy ? (
                              <span className="inline-flex items-center gap-1.5">
                                <Spinner size={12} light /> 正在加…
                              </span>
                            ) : (
                              '加进选项'
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setNewOpen(false);
                              setNewErr('');
                            }}
                            disabled={newBusy}
                            className="btn btn-plain h-10 flex-1 text-sm"
                          >
                            取消
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setNewOpen(true);
                          setNewErr('');
                        }}
                        className="mt-2 h-11 w-full rounded-2xl border-2 border-dashed border-[#F0DCC4] text-sm font-black text-[#B08A66] active:scale-[0.98]"
                      >
                        ＋ 新选项（这{pointName}怎么给的）
                      </button>
                    )}

                    <div className="mt-3 flex items-center justify-between rounded-2xl bg-[#FAF3E9] px-4 py-2">
                      <span className="text-sm font-black">数量</span>
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => setCount(Math.max(1, count - 1))}
                          className="h-10 w-10 rounded-full bg-white text-xl font-black"
                        >
                          −
                        </button>
                        <span className="num w-8 text-center text-2xl font-black">{count}</span>
                        <button
                          type="button"
                          onClick={() => setCount(Math.min(20, count + 1))}
                          className="h-10 w-10 rounded-full bg-white text-xl font-black"
                        >
                          ＋
                        </button>
                      </div>
                    </div>

                    <p className="mt-2 text-center text-sm font-bold text-[#9A7A5D]">
                      这次记 {pointEmoji} {selected ? selected.points * count : 0} {pointName}
                    </p>
                  </>
                ) : (
                  <>
                    <div className="mt-4 flex items-center justify-between rounded-2xl bg-[#FAF3E9] px-4 py-3">
                      <span className="text-sm font-black">扣多少{pointName}</span>
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => setAmount(Math.max(1, amount - 1))}
                          className="h-10 w-10 rounded-full bg-white text-xl font-black"
                        >
                          −
                        </button>
                        <span className="num w-8 text-center text-2xl font-black">{amount}</span>
                        <button
                          type="button"
                          onClick={() => setAmount(Math.min(200, amount + 1))}
                          className="h-10 w-10 rounded-full bg-white text-xl font-black"
                        >
                          ＋
                        </button>
                      </div>
                    </div>
                  </>
                )}

                <input
                  className="input mt-3"
                  placeholder={mode === 'add' ? '一句话备注（可不填）' : `为什么要扣${pointName}（必填）`}
                  maxLength={60}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />

                {error ? <p className="mt-3 text-center text-sm font-bold text-[#E2603F]">{error}</p> : null}

                <button type="button" onClick={submit} disabled={busy} className="btn btn-accent mt-5 h-14 w-full text-lg">
                  {busy ? (
                    <span className="inline-flex items-center gap-2">
                      <Spinner size={18} light /> 正在记…
                    </span>
                  ) : mode === 'add' ? (
                    '记上这段成长'
                  ) : (
                    '扣掉这些' + pointName
                  )}
                </button>
                <p className="mt-3 text-center text-xs text-[#B79B80]">只有家长能加减{pointName}，孩子那边只读</p>
              </>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
