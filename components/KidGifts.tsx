'use client';

import { useState } from 'react';
import PinPad from './PinPad';
import Spinner from './Spinner';
import { withBase } from '@/lib/base-path';
import { sfxFail, sfxSuccess, sayMessage, speak, warmUpAudio } from '@/lib/sfx';

type Gift = {
  id: string;
  name: string;
  desc?: string;
  emoji: string;
  cost: number;
  stock: number | null;
  maxQty?: number;
};
type Redemption = {
  id: string;
  giftName: string;
  giftEmoji: string;
  qty?: number;
  cost: number;
  status: 'pending' | 'done' | 'refunded';
  requestedAt: string;
};

const STATUS_TEXT: Record<string, string> = {
  pending: '等爸爸妈妈给你',
  done: '已经拿到啦',
  refunded: '已经退回来了',
};

export default function KidGifts({
  gifts,
  balance,
  hasPin,
  redemptions,
  pointName = '积分',
  pointEmoji = '💰',
  preview = false,
  onChanged,
}: {
  gifts: Gift[];
  balance: number;
  hasPin: boolean;
  redemptions: Redemption[];
  pointName?: string;
  pointEmoji?: string;
  preview?: boolean;
  onChanged?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<Gift | null>(null);
  const [qty, setQty] = useState(1);
  const [step, setStep] = useState<'detail' | 'pin' | 'set1' | 'set2' | 'done'>('detail');
  const [firstPin, setFirstPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [bump, setBump] = useState(0);

  /** 点文字就念出来：名字 + 简介（简介为空就只念名字） */
  function readGift(gift: Gift, extra?: string) {
    if (preview) return;
    warmUpAudio();
    const line = extra ? `${gift.name}。${extra}` : [gift.name, gift.desc].filter(Boolean).join('。');
    speak(line);
  }

  function pick(gift: Gift) {
    if (gift.stock !== null && gift.stock <= 0) return;
    setSel(gift);
    setQty(1);
    setStep('detail');
    setError('');
    setOpen(true);
    if (preview) return;
    warmUpAudio();
    // 点开就自己把「还差几分」读出来，不用再点发音按钮
    if (balance < gift.cost) {
      sfxFail();
      speak(`还差 ${gift.cost - balance} ${pointName}，加油哦！`);
      setBump((n) => n + 1);
    } else if (gift.desc) {
      speak(gift.desc);
    }
  }

  function close() {
    if (busy) return;
    setOpen(false);
    setError('');
    setFirstPin('');
  }

  async function redeem(pin: string) {
    if (!sel || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(withBase('/api/kid'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'redeem', giftId: sel.id, qty, pin }),
      });
      const data = await res.json();
      setBusy(false);
      if (!data.ok) {
        if (data.needSetPin) {
          setStep('set1');
          setError('');
          return;
        }
        const msg = data.message ?? '没换成功，再试一次';
        sfxFail();
        sayMessage(msg);
        setError(msg);
        setBump((n) => n + 1);
        return;
      }
      sfxSuccess();
      speak(`兑换成功！${sel.name}${qty > 1 ? ` ${qty} 个` : ''}，记得找爸爸妈妈拿哦`);
      setStep('done');
      onChanged?.();
    } catch {
      setBusy(false);
      sfxFail();
      speak('网络不太好，再试一次');
      setError('网络不太好，再试一次');
    }
  }

  async function savePinThenRedeem(pin: string) {
    if (busy) return;
    setBusy(true);
    const res = await fetch(withBase('/api/kid'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'set-pin', pin }),
    });
    const data = await res.json();
    setBusy(false);
    if (!data.ok) {
      sfxFail();
      sayMessage(data.message, '密码没设置成功');
      setError(data.message ?? '密码没设置成功');
      setStep('set1');
      return;
    }
    await redeem(pin);
  }

  function onPin(pin: string) {
    if (step === 'pin') {
      void redeem(pin);
      return;
    }
    if (step === 'set1') {
      setFirstPin(pin);
      setStep('set2');
      setError('');
      return;
    }
    if (step === 'set2') {
      if (pin !== firstPin) {
        setFirstPin('');
        setStep('set1');
        setError('两次输入不一样，重新设置吧');
        sfxFail();
        speak('两次输入不一样，重新设置吧');
        return;
      }
      void savePinThenRedeem(pin);
    }
  }

  const unitCost = sel?.cost ?? 0;
  const maxQty = Math.max(1, Math.min(sel?.maxQty ?? 1, sel?.stock == null ? 99 : sel.stock));
  const showQty = !!sel && maxQty > 1;
  const totalCost = unitCost * qty;
  const canAfford = sel ? balance >= totalCost : false;
  const canAddMore = qty < maxQty;

  return (
    <>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {gifts.map((gift) => {
          const enough = balance >= gift.cost;
          const soldOut = gift.stock !== null && gift.stock <= 0;
          return (
            <button
              key={gift.id}
              type="button"
              onClick={() => pick(gift)}
              disabled={soldOut}
              className={`card p-4 text-left transition active:scale-[0.97] ${soldOut ? 'opacity-50' : ''}`}
            >
              <div className="text-[34px] leading-none">{gift.emoji}</div>
              <div
                className="mt-2 text-sm font-black leading-tight"
                onClick={(e) => {
                  e.stopPropagation();
                  readGift(gift);
                }}
              >
                {gift.name}
                <span className="ml-1 text-xs font-normal text-[#C4A88C]">🔊</span>
              </div>
              {gift.desc ? (
                <div
                  className="mt-1 line-clamp-2 text-xs leading-snug text-[#9A7A5D]"
                  onClick={(e) => {
                    e.stopPropagation();
                    readGift(gift);
                  }}
                >
                  {gift.desc}
                </div>
              ) : null}
              <div className="mt-1.5 flex items-center gap-1.5">
                <span className="rounded-full bg-[#FFF2E2] px-2 py-0.5 text-xs font-black text-[#A8621F]">
                  {gift.cost} {pointName}
                </span>
                {soldOut ? (
                  <span className="text-xs text-[#B79B80]">已兑完</span>
                ) : enough ? (
                  <span className="text-xs font-bold text-[#2E9963]">可以换</span>
                ) : (
                  <span className="text-xs text-[#B79B80]">差 {gift.cost - balance} {pointName}</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {gifts.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-white/70 p-6 text-center text-sm text-[#9A7A5D]">
          心愿屋还空着，等爸爸妈妈加几个吧
        </p>
      ) : null}

      <h2 className="mt-7 text-base font-black">已经实现的心愿</h2>
      <div className="card mt-3 overflow-hidden">
        {redemptions.length === 0 ? (
          <p className="p-5 text-center text-sm text-[#9A7A5D]">还没有兑换过，攒够{pointName}试试看</p>
        ) : (
          redemptions.map((r, i) => (
            <div key={r.id} className={`flex items-center gap-3 px-4 py-3 ${i > 0 ? 'border-t border-[#F5EADB]' : ''}`}>
              <span className="text-2xl">{r.giftEmoji}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-black">
                  {r.giftName}
                  {(r.qty ?? 1) > 1 ? ` ×${r.qty}` : ''}
                </p>
                <p className="text-xs text-[#9A7A5D]">{r.requestedAt.slice(5, 16)} · {r.cost} {pointName}</p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-black ${
                  r.status === 'pending'
                    ? 'bg-[#FFF2E2] text-[#A8621F]'
                    : r.status === 'done'
                      ? 'bg-[#E6F6EC] text-[#2E9963]'
                      : 'bg-[#F1ECE5] text-[#9A7A5D]'
                }`}
              >
                {STATUS_TEXT[r.status]}
              </span>
            </div>
          ))
        )}
      </div>

      {open && sel ? (
        <div className="sheet-mask" onClick={close}>
          <div className="sheet relative" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-bar" />

            {busy ? (
              <div className="busy-veil">
                <div className="flex flex-col items-center gap-2">
                  <Spinner size={24} />
                  <p className="text-sm font-black text-[#A8621F]">正在兑换，等一下…</p>
                </div>
              </div>
            ) : null}

            {step === 'detail' ? (
              <div className="text-center">
                <div className="text-[64px] leading-none animate-float">{sel.emoji}</div>
                <h3
                  className="mt-3 text-xl font-black"
                  onClick={() => readGift(sel)}
                >
                  {sel.name}
                </h3>
                {sel.desc ? (
                  <button
                    type="button"
                    className="mt-2 w-full rounded-2xl bg-[#FFF6EA] px-4 py-3 text-left text-sm leading-relaxed text-[#8A6A4B]"
                    onClick={() => readGift(sel)}
                  >
                    {sel.desc}
                    <span className="ml-1 text-xs text-[#C4A88C]">🔊 点一下听</span>
                  </button>
                ) : null}
                <p className="mt-1 text-sm text-[#9A7A5D]">需要 {sel.cost} {pointName}</p>

                {showQty ? (
                  <div className="mt-4 flex items-center justify-center gap-4">
                    <button
                      type="button"
                      className="grid h-11 w-11 place-items-center rounded-full bg-white text-xl font-black text-[#A8621F] shadow disabled:opacity-40"
                      disabled={qty <= 1}
                      onClick={() => {
                        const next = Math.max(1, qty - 1);
                        setQty(next);
                        speak(`要 ${next} 个`);
                      }}
                    >
                      −
                    </button>
                    <div className="min-w-[72px]">
                      <div className="num text-2xl font-black">{qty}</div>
                      <div className="text-xs text-[#9A7A5D]">最多 {maxQty} 个</div>
                    </div>
                    <button
                      type="button"
                      className="grid h-11 w-11 place-items-center rounded-full bg-white text-xl font-black text-[#A8621F] shadow disabled:opacity-40"
                      disabled={!canAddMore}
                      onClick={() => {
                        const next = Math.min(maxQty, qty + 1);
                        setQty(next);
                        speak(`要 ${next} 个，一共 ${unitCost * next} ${pointName}`);
                      }}
                    >
                      ＋
                    </button>
                  </div>
                ) : null}

                <div className="card mt-4 p-4 text-left">
                  <div className="flex justify-between text-sm">
                    <span className="text-[#9A7A5D]">我现在有</span>
                    <span className="num font-black">{balance} {pointName}</span>
                  </div>
                  <div className="mt-2 flex justify-between text-sm">
                    <span className="text-[#9A7A5D]">这次要花</span>
                    <span className="num font-black">{totalCost} {pointName}</span>
                  </div>
                  <div className="mt-2 flex justify-between text-sm">
                    <span className="text-[#9A7A5D]">换完还剩</span>
                    <span className="num font-black">{Math.max(0, balance - totalCost)} {pointName}</span>
                  </div>
                </div>

                {!canAfford ? (
                  <p key={bump} className="mt-4 text-sm font-bold text-[#E2603F] animate-shake">
                    还差 {totalCost - balance} {pointName}，加油哦！
                  </p>
                ) : null}

                <button
                  type="button"
                  className={`btn mt-5 h-14 w-full text-lg ${!preview && canAfford ? 'btn-accent' : 'btn-plain opacity-80'}`}
                  disabled={preview}
                  onClick={() => {
                    if (preview) return;
                    warmUpAudio();
                    if (!canAfford) {
                      sfxFail();
                      speak(`还差 ${totalCost - balance} ${pointName}，加油哦！`);
                      setBump((n) => n + 1);
                      return;
                    }
                    setError('');
                    setStep(hasPin ? 'pin' : 'set1');
                  }}
                >
                  {preview
                    ? '家长预览中，不能兑换'
                    : canAfford
                      ? `确认兑换${qty > 1 ? ` ${qty} 个` : ''}`
                      : `还差 ${totalCost - balance} ${pointName}`}
                </button>
                <button type="button" className="mt-3 w-full text-sm font-bold text-[#9A7A5D]" onClick={close}>
                  再想想
                </button>
              </div>
            ) : null}

            {step === 'pin' ? (
              <PinPad
                title="输入支付密码"
                hint={`保护你的${pointName}，别告诉别人哦`}
                error={error}
                busy={busy}
                onSubmit={onPin}
                onBack={() => {
                  setStep('detail');
                  setError('');
                }}
              />
            ) : null}

            {step === 'set1' ? (
              <PinPad
                title="设置支付密码"
                hint="第一次兑换，先设一个 4 位密码"
                error={error}
                busy={busy}
                onSubmit={onPin}
                onBack={() => setStep('detail')}
              />
            ) : null}

            {step === 'set2' ? (
              <PinPad
                title="再输一次"
                hint="确认刚才的 4 位密码"
                error={error}
                busy={busy}
                onSubmit={onPin}
                onBack={() => {
                  setStep('set1');
                  setError('');
                }}
              />
            ) : null}

            {step === 'done' ? (
              <div className="py-8 text-center animate-pop">
                <div className="text-[72px] leading-none">{sel.emoji}</div>
                <h3 className="mt-4 text-2xl font-black">兑换成功！</h3>
                <p className="mt-2 text-sm text-[#9A7A5D]">{pointEmoji} {pointName}已经扣好啦，记得找爸爸妈妈拿哦～</p>
                <button type="button" className="btn btn-accent mt-6 h-13 w-full py-3 text-lg" onClick={close}>
                  完成
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
