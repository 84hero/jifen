'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Spinner from './Spinner';
import { withBase } from '@/lib/base-path';
import { sfxFail, sayMessage } from '@/lib/sfx';

export default function ParentLogin({ code, familyName }: { code?: string; familyName?: string }) {
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError('');
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      setError('手机号是 11 位数字');
      return;
    }
    if (!password.trim()) {
      setError('先输入密码');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch(withBase('/api/auth'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'parent-login', ...(code ? { code } : {}), phone, password }),
      });
      const data = await res.json();
      if (!data.ok) {
        const msg = data.message ?? '登录失败，再试一次';
        sfxFail();
        sayMessage(msg);
        setError(msg);
        return;
      }
      router.push('/parent');
    } catch {
      setError('网络不太好，再试一次');
      sayMessage('网络不太好，再试一次');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card mt-6 p-5" onSubmit={submit}>
      <div>
        <p className="text-xs font-bold text-[#9A7A5D]">家长登录</p>
        {familyName ? <p className="text-lg font-black">{familyName}</p> : null}
        <p className="mt-1 text-xs text-[#9A7A5D]">手机号 + 密码，不用记家庭编码</p>
      </div>

      <label className="mt-4 block text-sm font-bold">手机号</label>
      <input
        className="input mt-2 text-center text-lg font-black tracking-[0.1em]"
        inputMode="numeric"
        maxLength={11}
        autoComplete="tel"
        placeholder="11 位手机号"
        value={phone}
        onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
      />

      <label className="mt-3 block text-sm font-bold">密码</label>
      <input
        type="password"
        className="input mt-2 text-center text-lg font-black tracking-[0.1em]"
        autoComplete="current-password"
        maxLength={32}
        placeholder="至少 6 位"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />

      {error ? <p className="mt-3 text-sm font-bold text-[#E2603F]">{error}</p> : null}

      <button type="submit" disabled={busy} className="btn btn-accent mt-4 h-12 w-full">
        {busy ? (
          <span className="inline-flex items-center gap-2">
            <Spinner size={16} light /> 正在登录…
          </span>
        ) : (
          '进入家长中心'
        )}
      </button>
      <p className="mt-2 text-center text-xs text-[#B79B80]">忘记密码可以用安全问题找回，或让 owner 重置</p>
    </form>
  );
}
