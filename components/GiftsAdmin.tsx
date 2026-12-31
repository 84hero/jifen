'use client';

import { useState } from 'react';
import Spinner from './Spinner';
import { withBase } from '@/lib/base-path';
import { sayMessage, sfxSuccess, speak } from '@/lib/sfx';

type Gift = {
  id: string;
  name: string;
  desc?: string;
  emoji: string;
  cost: number;
  stock: number | null;
  maxQty?: number;
  active: boolean;
};
type Pending = {
  id: string;
  memberName: string;
  giftName: string;
  giftEmoji: string;
  qty?: number;
  cost: number;
  requestedAt: string;
};

/** 心愿图标：常见礼物、玩具、零食、玩乐、文具分几类，够家长随手挑 */
const GIFTS_EMOJI = [
  '🎁', '🧸', '🪀', '🧩', '🎲', '🪁', '🎈', '🎉',
  '🍭', '🍫', '🍪', '🍦', '🍰', '🍿', '🥤', '🍕',
  '📺', '🎮', '🎬', '🎟️', '🎡', '🎢', '🎠', '🎪',
  '⚽', '🏀', '🏸', '🏓', '🚲', '🛹', '🛴', '🏊',
  '🎨', '🖌️', '🎹', '🎸', '🎤', '🥁', '📚', '📖',
  '🐶', '🐱', '🐰', '🦄', '🚗', '✈️', '🏕️', '🌱',
];

export default function GiftsAdmin({
  gifts,
  pending,
  pointName = '积分',
  pointEmoji = '💰',
}: {
  gifts: Gift[];
  pending: Pending[];
  pointName?: string;
  pointEmoji?: string;
}) {
  const [giftRows, setGiftRows] = useState<Gift[]>(gifts);
  const [pendingRows, setPendingRows] = useState<Pending[]>(pending);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [emoji, setEmoji] = useState('🎁');
  const [cost, setCost] = useState('20');
  const [stock, setStock] = useState('');
  const [maxQty, setMaxQty] = useState('1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  async function addGift() {
    if (busy) return;
    setError('');
    if (!name.trim()) return setError('给心愿起个名字');
    const costNum = Number(cost);
    if (!Number.isFinite(costNum) || costNum < 1) return setError(`需要多少${pointName}？`);
    setBusy(true);
    const res = await fetch(withBase('/api/gifts'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name.trim(),
        desc: desc.trim(),
        emoji,
        cost: costNum,
        stock: stock.trim() === '' ? null : Number(stock),
        maxQty: Number(maxQty) || 1,
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!data.ok) {
      const msg = data.message ?? '添加失败';
      sayMessage(msg);
      setError(msg);
      return;
    }
    setName('');
    setDesc('');
    setCost('20');
    setStock('');
    setMaxQty('1');
    setAdding(false);
    if (data.gift) setGiftRows((prev) => [...prev, data.gift as Gift]);
    sfxSuccess();
    speak('心愿加好啦');
  }

  async function toggle(gift: Gift) {
    if (busyKey) return;
    setBusyKey(`toggle-${gift.id}`);
    try {
      await fetch(withBase('/api/gifts'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: gift.id, active: !gift.active }),
      });
      setGiftRows((prev) => prev.map((g) => (g.id === gift.id ? { ...g, active: !g.active } : g)));
    } finally {
      setBusyKey(null);
    }
  }

  async function remove(id: string) {
    if (busyKey) return;
    setBusyKey(`del-${id}`);
    try {
      await fetch(withBase(`/api/gifts?id=${id}`), { method: 'DELETE' });
      setGiftRows((prev) => prev.filter((g) => g.id !== id));
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRedemption(id: string, action: 'done' | 'refund') {
    if (busyKey) return;
    setBusyKey(`rd-${id}-${action}`);
    try {
      const res = await fetch(withBase('/api/redemptions'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action }),
      });
      const data = await res.json();
      if (!data.ok) {
        sayMessage(data.message, '没处理成功');
        return;
      }
      sfxSuccess();
      speak(action === 'done' ? '确认好了，记得把心愿礼物给孩子' : `${pointName}已经退回给孩子啦`);
      setPendingRows((prev) => prev.filter((p) => p.id !== id));
    } catch {
      sayMessage('网络不太好，再试一次');
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-4">
      {pendingRows.length > 0 ? (
        <section className="card overflow-hidden">
          <div className="flex items-center gap-2 bg-[#FFF4E6] px-5 py-3">
            <span className="text-lg">🔔</span>
            <h2 className="text-sm font-black">等着你确认的兑换</h2>
            <span className="ml-auto rounded-full bg-[#FF8A3D] px-2 py-0.5 text-xs font-black text-white">
              {pendingRows.length}
            </span>
          </div>
          {pendingRows.map((p, i) => (
            <div key={p.id} className={`px-4 py-3 ${i > 0 ? 'border-t border-[#F5EADB]' : ''}`}>
              <div className="flex items-center gap-3">
                <span className="text-2xl">{p.giftEmoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-black">
                    {p.memberName} 兑换「{p.giftName}」{(p.qty ?? 1) > 1 ? ` ×${p.qty}` : ''}
                  </p>
                  <p className="text-xs text-[#9A7A5D]">{p.requestedAt.slice(5, 16)} · 已扣 {p.cost} {pointName}</p>
                </div>
              </div>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  className="btn btn-accent h-9 flex-1 text-xs"
                  onClick={() => handleRedemption(p.id, 'done')}
                  disabled={busyKey === `rd-${p.id}-done`}
                >
                  {busyKey === `rd-${p.id}-done` ? (
                    <span className="inline-flex items-center gap-1">
                      <Spinner size={11} light /> 处理中
                    </span>
                  ) : (
                    '已经给了'
                  )}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost h-9 flex-1 text-xs"
                  onClick={() => handleRedemption(p.id, 'refund')}
                  disabled={busyKey === `rd-${p.id}-refund`}
                >
                  {busyKey === `rd-${p.id}-refund` ? (
                    <span className="inline-flex items-center gap-1">
                      <Spinner size={11} /> 退回中
                    </span>
                  ) : (
                    `退回${pointName}`
                  )}
                </button>
              </div>
            </div>
          ))}
        </section>
      ) : null}

      <section className="card p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-black">心愿屋</h2>
            <p className="mt-1 text-xs text-[#9A7A5D]">孩子自己兑换，{pointEmoji} {pointName}当场扣掉</p>
          </div>
          <button type="button" className="btn btn-ghost px-4 py-2 text-sm" onClick={() => setAdding(!adding)}>
            {adding ? '收起' : '＋ 加心愿'}
          </button>
        </div>

        {adding ? (
          <div className="mt-4 rounded-2xl bg-[#FFF8F0] p-4">
            <label className="text-sm font-bold">心愿名字</label>
            <input
              className="input mt-2"
              placeholder="比如：乐高小套装"
              maxLength={20}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />

            <p className="mt-3 text-sm font-bold">
              一句话简介 <span className="text-xs font-normal text-[#9A7A5D]">（可空，孩子能点着听）</span>
            </p>
            <input
              className="input mt-2"
              placeholder="比如：和爸爸妈妈去店里自己挑"
              maxLength={100}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
            />

            <p className="mt-3 text-sm font-bold">图标</p>
            <div className="mt-2 grid max-h-[168px] grid-cols-8 gap-1.5 overflow-y-auto pr-1">
              {GIFTS_EMOJI.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setEmoji(e)}
                  className={`grid h-9 w-9 place-items-center rounded-full text-lg ${
                    emoji === e ? 'bg-[#FFE3C4] ring-2 ring-[#FFB56B]' : 'bg-white'
                  }`}
                >
                  {e}
                </button>
              ))}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-bold">需要{pointName}</label>
                <input
                  className="input mt-2 text-center font-black"
                  inputMode="numeric"
                  value={cost}
                  onChange={(e) => setCost(e.target.value.replace(/\D/g, '').slice(0, 4))}
                />
              </div>
              <div>
                <label className="text-sm font-bold">库存（可空）</label>
                <input
                  className="input mt-2 text-center"
                  inputMode="numeric"
                  placeholder="不限"
                  value={stock}
                  onChange={(e) => setStock(e.target.value.replace(/\D/g, '').slice(0, 4))}
                />
              </div>
            </div>

            <div className="mt-3">
              <label className="text-sm font-bold">单次兑换最多几个</label>
              <input
                className="input mt-2 text-center font-black"
                inputMode="numeric"
                value={maxQty}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, '').slice(0, 2);
                  setMaxQty(v === '' ? '' : String(Math.min(20, Math.max(1, Number(v)))));
                }}
              />
              <p className="mt-1 text-xs text-[#9A7A5D]">
                默认 1 个：孩子只能一次换一个，页面上不出现数量选择
              </p>
            </div>

            {error ? <p className="mt-3 text-sm font-bold text-[#E2603F]">{error}</p> : null}

            <button type="button" className="btn btn-accent mt-3 h-11 w-full" onClick={addGift} disabled={busy}>
              {busy ? (
                <span className="inline-flex items-center gap-2">
                  <Spinner size={14} light /> 正在上架…
                </span>
              ) : (
                '上架'
              )}
            </button>
          </div>
        ) : null}

        <div className="mt-4 divide-y divide-[#F5EADB]">
          {giftRows.length === 0 ? (
            <p className="py-4 text-center text-sm text-[#9A7A5D]">还没有心愿，先加几个吧</p>
          ) : (
            giftRows.map((gift) => (
              <div key={gift.id} className="flex items-center gap-3 py-3">
                <span className="text-2xl">{gift.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-black">
                    {gift.name}
                    {!gift.active ? <span className="ml-1 text-xs font-normal text-[#B79B80]">（已下架）</span> : null}
                  </p>
                  {gift.desc ? (
                    <p className="truncate text-xs text-[#B79B80]">{gift.desc}</p>
                  ) : null}
                  <p className="text-xs text-[#9A7A5D]">
                    {gift.cost} {pointName} · {gift.stock === null ? '不限量' : `剩 ${gift.stock} 个`} · 单次最多{' '}
                    {gift.maxQty ?? 1} 个
                  </p>
                </div>
                <button
                  type="button"
                  className="text-xs font-bold text-[#A8621F]"
                  onClick={() => toggle(gift)}
                  disabled={busyKey === `toggle-${gift.id}`}
                >
                  {busyKey === `toggle-${gift.id}` ? <Spinner size={11} /> : gift.active ? '下架' : '上架'}
                </button>
                <button
                  type="button"
                  className="text-xs font-bold text-[#C4A88C]"
                  onClick={() => remove(gift.id)}
                  disabled={busyKey === `del-${gift.id}`}
                >
                  {busyKey === `del-${gift.id}` ? <Spinner size={11} /> : '删除'}
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
