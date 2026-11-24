'use client';

import { useState } from 'react';
import PinPad from './PinPad';
import Spinner from './Spinner';
import { withBase } from '@/lib/base-path';
import { sfxFail, sfxSuccess, sayMessage, speak, warmUpAudio } from '@/lib/sfx';

type Gift = { id: string; name: string; emoji: string; cost: number; stock: number | null };
type Redemption = {
  id: string;
  giftName: string;
  giftEmoji: string;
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
  const [step, setStep] = useState<'detail' | 'pin' | 'set1' | 'set2' | 'done'>('detail');
  const [firstPin, setFirstPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [bump, setBump] = useState(0);

  function pick(gift: Gift) {
    if (gift.stock !== null && gift.stock <= 0) return;
    setSel(gift);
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
        body: JSON.stringify({ action: 'redeem', giftId: sel.id, pin }),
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
      speak(`兑换成功！${sel.name}，记得找爸爸妈妈拿哦`);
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

  const canAfford = sel ? balance >= sel.cost : false;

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
              <div className="mt-2 text-sm font-black leading-tight">{gift.name}</div>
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
                <p className="truncate text-sm font-black">{r.giftName}</p>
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
                <h3 className="mt-3 text-xl font-black">{sel.name}</h3>
                <p className="mt-1 text-sm text-[#9A7A5D]">需要 {sel.cost} {pointName}</p>

                <div className="card mt-4 p-4 text-left">
                  <div className="flex justify-between text-sm">
                    <span className="text-[#9A7A5D]">我现在有</span>
                    <span className="num font-black">{balance} {pointName}</span>
                  </div>
                  <div className="mt-2 flex justify-between text-sm">
                    <span className="text-[#9A7A5D]">换完还剩</span>
                    <span className="num font-black">{Math.max(0, balance - sel.cost)} {pointName}</span>
                  </div>
                </div>

                {!canAfford ? (
                  <p key={bump} className="mt-4 text-sm font-bold text-[#E2603F] animate-shake">
                    还差 {sel.cost - balance} {pointName}，加油哦！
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
                      speak(`还差 ${sel.cost - balance} ${pointName}，加油哦！`);
                      setBump((n) => n + 1);
                      return;
                    }
                    setError('');
                    setStep(hasPin ? 'pin' : 'set1');
                  }}
                >
                  {preview ? '家长预览中，不能兑换' : canAfford ? '确认兑换' : `还差 ${sel.cost - balance} ${pointName}`}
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
