'use client';

import { useState } from 'react';
import Spinner from './Spinner';
import { withBase } from '@/lib/base-path';
import { sayMessage, sfxSuccess, speak } from '@/lib/sfx';

export default function ParentPinCard({ hasPassword }: { hasPassword: boolean }) {
  const [open, setOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPassword2, setNewPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  function close() {
    if (busy) return;
    setOpen(false);
    setError('');
    setOldPassword('');
    setNewPassword('');
    setNewPassword2('');
  }

  async function save() {
    if (busy) return;
    setError('');
    if (!oldPassword) return setError('先输入原密码');
    if (newPassword.length < 6) return setError('新密码至少要 6 位');
    if (/\s/.test(newPassword)) return setError('新密码里不能有空格');
    if (newPassword === oldPassword) return setError('新密码和原密码一样，换一个吧');
    if (newPassword !== newPassword2) return setError('两次输入的新密码不一样');

    setBusy(true);
    try {
      const res = await fetch(withBase('/api/auth'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'parent-change-password', oldPassword, newPassword }),
      });
      const data = await res.json();
      if (!data.ok) {
        const msg = data.message ?? '改密码失败，再试一次';
        sayMessage(msg);
        setError(msg);
        return;
      }
      sfxSuccess();
      setOpen(false);
      setOldPassword('');
      setNewPassword('');
      setNewPassword2('');
      if (data.loggedOut) {
        setToast('密码已经换好了，请重新登录');
        window.setTimeout(() => {
          window.location.href = withBase('/login');
        }, 900);
        return;
      }
      speak('密码已经换好了');
      setToast('密码已经换好了');
      window.setTimeout(() => setToast(''), 2400);
    } catch {
      setError('网络不太好，再试一次');
      sayMessage('网络不太好，再试一次');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="card p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-black">我的登录密码</h2>
            <p className="mt-1 text-xs text-[#9A7A5D]">
              至少 6 位，字母数字都行。{hasPassword ? '' : '当前还没有设置密码'}
            </p>
          </div>
          <button type="button" className="btn btn-ghost px-4 py-2 text-sm" onClick={() => setOpen(true)}>
            修改
          </button>
        </div>
      </section>

      {open ? (
        <div className="sheet-mask" onClick={close}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-bar" />
            <h3 className="text-lg font-black">修改登录密码</h3>
            <p className="mt-1 text-xs text-[#9A7A5D]">只是你自己的密码，不影响其他家长</p>

            <label className="mt-4 block text-sm font-bold">原密码</label>
            <input
              type="password"
              className="input mt-2"
              autoComplete="current-password"
              maxLength={32}
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
            />

            <label className="mt-3 block text-sm font-bold">新密码（≥6 位）</label>
            <input
              type="password"
              className="input mt-2"
              autoComplete="new-password"
              maxLength={32}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />

            <label className="mt-3 block text-sm font-bold">再输一次新密码</label>
            <input
              type="password"
              className="input mt-2"
              autoComplete="new-password"
              maxLength={32}
              value={newPassword2}
              onChange={(e) => setNewPassword2(e.target.value)}
            />

            {error ? <p className="mt-3 text-sm font-bold text-[#E2603F]">{error}</p> : null}

            <button type="button" onClick={save} disabled={busy} className="btn btn-accent mt-4 h-12 w-full">
              {busy ? (
                <span className="inline-flex items-center gap-2">
                  <Spinner size={16} light /> 正在保存…
                </span>
              ) : (
                '保存新密码'
              )}
            </button>
            <button type="button" onClick={close} disabled={busy} className="btn btn-plain mt-2 h-11 w-full">
              算了
            </button>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div className="fixed left-1/2 top-6 z-[70] -translate-x-1/2 rounded-full bg-[#3A2A1C] px-4 py-2 text-sm font-bold text-white shadow-lg">
          {toast}
        </div>
      ) : null}
    </>
  );
}
