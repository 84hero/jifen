'use client';

import { useEffect, useState } from 'react';
import Spinner from './Spinner';
import { sfxSoft, sfxTick } from '@/lib/sfx';

export default function PinPad({
  title,
  hint,
  error,
  busy,
  onSubmit,
  onBack,
  digits = 4,
  minDigits,
}: {
  title: string;
  hint?: string;
  error?: string;
  busy?: boolean;
  onSubmit: (pin: string) => void;
  onBack?: () => void;
  /** 固定位数；传 'any' 表示长度不固定，需要点「确定」提交 */
  digits?: number | 'any';
  /** digits='any' 时最少几位才让点确定 */
  minDigits?: number;
}) {
  const [pin, setPin] = useState('');
  const fixed = digits === 'any' ? null : digits;
  const maxLen = fixed ?? 12;
  const minLen = fixed ?? (minDigits ?? 4);

  useEffect(() => {
    if (error) setPin('');
  }, [error]);

  function press(d: string) {
    if (busy) return;
    if (pin.length >= maxLen) return;
    sfxTick();
    const next = pin + d;
    setPin(next);
    if (fixed && next.length === fixed) {
      window.setTimeout(() => onSubmit(next), 60);
    }
  }

  function confirm() {
    if (busy || pin.length < minLen) return;
    onSubmit(pin);
  }

  const dotCount = fixed ?? Math.max(pin.length, minLen);

  return (
    <div className="text-center">
      <p className="text-lg font-black">{title}</p>
      {hint ? <p className="mt-1 text-sm text-[#9A7A5D]">{hint}</p> : null}

      <div className={`mt-6 flex flex-wrap justify-center gap-2.5 ${error ? 'animate-shake' : ''}`}>
        {Array.from({ length: dotCount }).map((_, i) => (
          <span key={i} className={`pin-dot ${i < pin.length ? 'on' : ''}`} />
        ))}
      </div>

      {error ? <p className="mt-3 text-sm font-bold text-[#E2603F]">{error}</p> : null}

      <div className={`mt-6 grid grid-cols-3 gap-2.5 transition ${busy ? 'opacity-50' : ''}`} aria-busy={busy}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => (
          <button key={k} type="button" className="keypad-key" onClick={() => press(k)} disabled={busy}>
            {k}
          </button>
        ))}
        <button
          type="button"
          className="keypad-key text-base text-[#9A7A5D]"
          onClick={onBack ?? undefined}
          disabled={!onBack || busy}
        >
          {onBack ? '返回' : ''}
        </button>
        <button type="button" className="keypad-key" onClick={() => press('0')} disabled={busy}>
          0
        </button>
        <button
          type="button"
          className="keypad-key text-base"
          onClick={() => {
            sfxSoft();
            setPin(pin.slice(0, -1));
          }}
          disabled={busy}
        >
          ⌫
        </button>
      </div>

      {fixed === null ? (
        <button
          type="button"
          onClick={confirm}
          disabled={busy || pin.length < minLen}
          className="btn btn-accent mt-4 h-12 w-full"
        >
          {busy ? (
            <span className="inline-flex items-center gap-2">
              <Spinner size={14} light /> 正在确认，别急…
            </span>
          ) : pin.length < minLen ? (
            `再输 ${minLen - pin.length} 位`
          ) : (
            '确定'
          )}
        </button>
      ) : null}

      {busy && fixed !== null ? (
        <p className="mt-4 flex items-center justify-center gap-2 text-sm font-black text-[#A8621F]">
          <Spinner size={14} /> 正在确认，别急…
        </p>
      ) : null}
    </div>
  );
}
