'use client';

import { useState } from 'react';
import Spinner from './Spinner';
import { withBase } from '@/lib/base-path';
import { sayMessage, sfxSuccess, sfxFail } from '@/lib/sfx';

export default function ResetPasswordForm({
  code,
  questions,
}: {
  code: string;
  questions: readonly string[];
}) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError('');
    if (!question) return setError('先选择你设置的问题');
    if (!answer.trim()) return setError('先填写答案');
    if (password.length < 6) return setError('新密码至少 6 位');
    if (password !== password2) return setError('两次输入的密码不一样');

    setBusy(true);
    try {
      const res = await fetch(withBase('/api/auth'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset-password', code, question, answer, newPassword: password }),
      });
      const data = await res.json();
      if (!data.ok) {
        const msg = data.message ?? '找回失败，再试一次';
        sfxFail();
        sayMessage(msg);
        setError(msg);
        return;
      }
      sfxSuccess();
      sayMessage('密码已经重新设置好了，去登录吧');
      setDone(true);
    } catch {
      setError('网络不太好，再试一次');
      sayMessage('网络不太好，再试一次');
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="card mt-6 p-6 text-center">
        <div className="text-4xl">✅</div>
        <p className="mt-3 text-base font-black">密码已经重新设置好了</p>
        <a href={withBase(`/login?code=${code}`)} className="btn btn-accent mt-5 h-12 w-full">
          去登录
        </a>
      </div>
    );
  }

  return (
    <form className="card mt-6 p-5" onSubmit={submit}>
      <p className="text-xs font-bold text-[#9A7A5D]">这一步只能重置 owner（家庭创建者）的密码</p>
      <p className="mt-2 text-xs text-[#9A7A5D]">选一下你创建家庭时设置的那个问题，再填答案。</p>

      <label className="mt-4 block text-sm font-bold">你设置的问题</label>
      <select
        className="input mt-2"
        value={question}
        onChange={(e) => {
          setQuestion(e.target.value);
          setError('');
        }}
      >
        <option value="">请选择问题</option>
        {questions.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>

      <label className="mt-4 block text-sm font-bold">你的答案</label>
      <input
        className="input mt-2"
        autoComplete="off"
        maxLength={40}
        placeholder="答案是创建家庭时填的"
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
      />

      <label className="mt-3 block text-sm font-bold">新密码（≥6 位）</label>
      <input
        type="password"
        className="input mt-2"
        autoComplete="new-password"
        maxLength={32}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />

      <label className="mt-3 block text-sm font-bold">再输一次</label>
      <input
        type="password"
        className="input mt-2"
        autoComplete="new-password"
        maxLength={32}
        value={password2}
        onChange={(e) => setPassword2(e.target.value)}
      />

      {error ? <p className="mt-3 text-sm font-bold text-[#E2603F]">{error}</p> : null}

      <button type="submit" disabled={busy} className="btn btn-accent mt-4 h-12 w-full">
        {busy ? (
          <span className="inline-flex items-center gap-2">
            <Spinner size={16} light /> 正在校验…
          </span>
        ) : (
          '重置密码'
        )}
      </button>
      <p className="mt-2 text-center text-xs text-[#B79B80]">其他家长忘记密码，请让 owner 在「家长账号」里重置</p>
    </form>
  );
}
