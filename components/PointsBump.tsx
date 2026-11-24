'use client';

import { useEffect, useRef, useState } from 'react';
import { sfxCoin, sfxSoft } from '@/lib/sfx';

type Props = {
  value: number;
  className?: string;
  /** 变化时的提示条位置，默认右侧 */
  badgeClassName?: string;
};

/** 积分数字：变化时弹一下、飘出 +N/-N，并撒几颗星星 */
export default function PointsBump({ value, className = '', badgeClassName = '' }: Props) {
  const prev = useRef(value);
  const [delta, setDelta] = useState<number | null>(null);
  const [burst, setBurst] = useState(0);

  useEffect(() => {
    if (value === prev.current) return;
    const diff = value - prev.current;
    prev.current = value;
    setDelta(diff);
    setBurst((n) => n + 1);
    if (diff > 0) sfxCoin();
    else sfxSoft();
    const timer = window.setTimeout(() => setDelta(null), 1200);
    return () => window.clearTimeout(timer);
  }, [value]);

  return (
    <span className={`relative inline-block ${className}`}>
      <span key={value} className={delta !== null ? 'animate-bump inline-block' : 'inline-block'}>
        {value}
      </span>

      {delta !== null ? (
        <span
          key={`d-${burst}`}
          className={`pointer-events-none absolute top-0 z-20 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-black shadow-sm animate-score-float ${
            delta > 0 ? 'bg-[#E6F6EC] text-[#2E9963]' : 'bg-[#FDECE7] text-[#E2603F]'
          } ${badgeClassName}`}
        >
          {delta > 0 ? `+${delta}` : delta}
        </span>
      ) : null}

      {delta !== null && delta > 0 ? (
        <span key={`s-${burst}`} aria-hidden className="pointer-events-none absolute inset-0 z-10">
          <span className="absolute left-1/2 -top-1 text-sm animate-sparkle">✨</span>
          <span className="absolute left-[64%] -top-3 text-xs animate-sparkle" style={{ animationDelay: '120ms' }}>
            ⭐
          </span>
          <span className="absolute left-[36%] -top-4 text-[10px] animate-sparkle" style={{ animationDelay: '240ms' }}>
            ✨
          </span>
        </span>
      ) : null}
    </span>
  );
}
