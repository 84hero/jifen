'use client';

import { useState } from 'react';
import PinPad from './PinPad';
import { withBase } from '@/lib/base-path';
import { sfxFail, sfxSuccess, sayMessage, speak } from '@/lib/sfx';

export default function PayPinForm({ hasPin, onChanged }: { hasPin: boolean; onChanged?: () => void }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'old' | 'new' | 'confirm' | 'done'>('new');
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function start() {
    setOpen(true);
    setError('');
    setOldPin('');
    setNewPin('');
    setStep(hasPin ? 'old' : 'new');
  }

  function close() {
    if (busy) return;
    setOpen(false);
    setError('');
  }

  async function save(pin: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    const res = await fetch(withBase('/api/kid'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'set-pin', pin, oldPin: oldPin || undefined }),
    });
    const data = await res.json();
    setBusy(false);
    if (!data.ok) {
      sfxFail();
      sayMessage(data.message, '没设置成功');
      setError(data.message ?? '没设置成功');
      setStep(hasPin ? 'old' : 'new');
      return;
    }
    sfxSuccess();
    speak('支付密码设置好啦，以后兑换心愿要输它');
    setStep('done');
    onChanged?.();
  }

  function onPin(pin: string) {
    if (step === 'old') {
      setOldPin(pin);
      setStep('new');
      setError('');
      return;
    }
    if (step === 'new') {
      setNewPin(pin);
      setStep('confirm');
      setError('');
      return;
    }
    if (step === 'confirm') {
      if (pin !== newPin) {
        setNewPin('');
        setStep('new');
        setError('两次输入不一样，再设一次');
        sfxFail();
        speak('两次输入不一样，再设一次');
        return;
      }
      void save(pin);
    }
  }

  return (
    <>
      <button type="button" onClick={start} className="flex w-full items-center gap-3 py-1 text-left">
        <span className="text-xl">🔐</span>
        <span className="flex-1">
          <span className="block text-sm font-black">支付密码</span>
          <span className="block text-xs text-[#9A7A5D]">
            {hasPin ? '已经设置，兑换心愿时要输' : '还没设置，兑换前先设一个'}
          </span>
        </span>
        <span className="text-sm font-bold text-[#A8621F]">{hasPin ? '修改' : '去设置'}</span>
      </button>

      {open ? (
        <div className="sheet-mask" onClick={close}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-bar" />
            {step === 'done' ? (
              <div className="py-8 text-center animate-pop">
                <div className="text-6xl">🔐</div>
                <h3 className="mt-3 text-2xl font-black">设置好啦！</h3>
                <p className="mt-2 text-sm text-[#9A7A5D]">以后换心愿要输这个 4 位密码</p>
                <button type="button" className="btn btn-accent mt-6 h-12 w-full" onClick={close}>
                  完成
                </button>
              </div>
            ) : (
              <PinPad
                key={step}
                title={step === 'old' ? '先输原来的密码' : step === 'new' ? '设置新的 4 位密码' : '再输一次'}
                hint={step === 'confirm' ? '确认刚才的密码' : '别告诉别人哦'}
                error={error}
                busy={busy}
                onSubmit={onPin}
                onBack={step === 'old' ? close : undefined}
              />
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
