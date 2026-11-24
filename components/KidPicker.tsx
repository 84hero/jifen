'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Spinner from './Spinner';
import { withBase } from '@/lib/base-path';
import { sfxFail, sayMessage } from '@/lib/sfx';

type Kid = { id: string; name: string; emoji: string; color: string };

export default function KidPicker({
  kid,
  code,
  pointName = '积分',
}: {
  kid: Kid;
  code?: string;
  pointName?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function enter() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(withBase('/api/auth'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'kid-select', memberId: kid.id, code }),
      });
      const data = await res.json();
      if (data.ok) {
        router.push('/kid');
        return;
      }
      const msg = data.message ?? '进不去，再试一次';
      sfxFail();
      sayMessage(msg);
      setError(msg);
    } catch {
      setError('网络不太好，再试一次');
      sayMessage('网络不太好，再试一次');
    }
    setBusy(false);
  }

  return (
    <button
      type="button"
      onClick={enter}
      disabled={busy}
      className="card p-5 text-left transition active:scale-[0.97]"
      style={{ borderColor: `${kid.color}33` }}
    >
      <div
        className="grid h-16 w-16 place-items-center rounded-full text-[32px]"
        style={{ background: `${kid.color}22` }}
      >
        {kid.emoji}
      </div>
      <div className="mt-3 text-lg font-black">{kid.name}</div>
      <div className={`mt-1 text-xs font-bold text-[#A28468] ${busy ? 'opacity-70' : ''}`}>
        {error ? (
          <span className="text-[#E2603F]">{error}</span>
        ) : busy ? (
          <span className="inline-flex items-center gap-1.5 text-[#A8621F]">
            <Spinner size={12} /> 正在进入…
          </span>
        ) : (
          `点我看看${pointName}`
        )}
      </div>
    </button>
  );
}
