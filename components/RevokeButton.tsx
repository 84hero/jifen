'use client';

import { useState } from 'react';
import Spinner from './Spinner';
import { withBase } from '@/lib/base-path';
import { sayMessage, sfxSoft, speak } from '@/lib/sfx';

export default function RevokeButton({ recordId }: { recordId: string }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  async function revoke() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(withBase('/api/points'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recordId }),
      });
      const data = await res.json();
      if (!data.ok) {
        const msg = data.message ?? '撤销失败';
        sayMessage(msg);
        setError(msg);
        return;
      }
      setConfirming(false);
      setDone(true);
      sfxSoft();
      speak('已经撤销了');
    } catch {
      setError('网络不太好，再试一次');
      sayMessage('网络不太好，再试一次');
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return <span className="text-xs font-bold text-[#E2603F]">{error}</span>;
  }

  if (done) {
    return <span className="text-xs font-bold text-[#B7A48F]">已撤销</span>;
  }

  if (!confirming) {
    return (
      <button type="button" className="text-xs font-bold text-[#B08A66]" onClick={() => setConfirming(true)}>
        撤销
      </button>
    );
  }

  return (
    <span className="flex items-center gap-2">
      <button type="button" className="text-xs font-bold text-[#E2603F]" onClick={revoke} disabled={busy}>
        {busy ? (
          <span className="inline-flex items-center gap-1">
            <Spinner size={11} /> 撤销中
          </span>
        ) : (
          '确认撤销'
        )}
      </button>
      <button type="button" className="text-xs font-bold text-[#9A7A5D]" onClick={() => setConfirming(false)}>
        算了
      </button>
    </span>
  );
}
