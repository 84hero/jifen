'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Spinner from './Spinner';
import { withBase } from '@/lib/base-path';

export default function AuthButton({
  mode,
  label,
  className = '',
}: {
  mode: 'logout' | 'switch';
  label?: string;
  className?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function run() {
    if (busy) return;
    setBusy(true);
    try {
      await fetch(withBase('/api/auth'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      });
    } catch {
      // 网络失败也照样回首页
    }
    router.push('/');
  }

  return (
    <button type="button" onClick={run} className={className} disabled={busy}>
      {busy ? (
        <span className="inline-flex items-center gap-1">
          <Spinner size={11} /> 正在退出
        </span>
      ) : (
        (label ?? (mode === 'logout' ? '退出' : '切换身份'))
      )}
    </button>
  );
}
