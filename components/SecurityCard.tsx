'use client';

import { useState } from 'react';
import Spinner from './Spinner';
import { withBase } from '@/lib/base-path';
import { RESET_QUESTIONS } from '@/lib/reset-questions';
import { sayMessage, sfxSuccess, speak } from '@/lib/sfx';

export default function SecurityCard({ question, pointName = '积分' }: { question: string | null; pointName?: string }) {
  const [editing, setEditing] = useState(false);
  const [q, setQ] = useState(question ?? '');
  const [a, setA] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dangerOpen, setDangerOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [dangerAnswer, setDangerAnswer] = useState('');
  const [dangerBusy, setDangerBusy] = useState(false);
  const [dangerError, setDangerError] = useState('');
  // 旧家庭可能存着早期自定义的问题，保留为第一项，避免一打开就丢
  const questionOptions =
    q && !RESET_QUESTIONS.includes(q) ? [q, ...RESET_QUESTIONS] : RESET_QUESTIONS;

  async function save() {
    if (busy) return;
    setError('');
    if (!q.trim()) return setError('问题不能空着');
    if (!a.trim()) return setError('答案要填');

    setBusy(true);
    try {
      const res = await fetch(withBase('/api/family'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q.trim(), answer: a.trim() }),
      });
      const data = await res.json();
      if (!data.ok) {
        const msg = data.message ?? '保存失败';
        sayMessage(msg);
        setError(msg);
        return;
      }
      sfxSuccess();
      speak('找回问题更新好啦');
      setEditing(false);
      setA('');
    } catch {
      setError('网络不太好，再试一次');
    } finally {
      setBusy(false);
    }
  }

  async function removeFamily() {
    if (dangerBusy) return;
    setDangerError('');
    if (confirmText !== '注销家庭') {
      setDangerError('请输入「注销家庭」确认');
      return;
    }
    if (!q) {
      setDangerError('先设置找回问题，才能注销家庭');
      return;
    }
    if (!dangerAnswer.trim()) {
      setDangerError('请填写找回密码的问题答案');
      return;
    }
    setDangerBusy(true);
    try {
      const res = await fetch(withBase('/api/family'), {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: confirmText, question: q, answer: dangerAnswer.trim() }),
      });
      const data = await res.json();
      if (!data.ok) {
        setDangerError(data.message ?? '注销失败，再试一次');
        return;
      }
      window.location.href = withBase('/');
    } catch {
      setDangerError('网络不太好，再试一次');
    } finally {
      setDangerBusy(false);
    }
  }

  return (
    <>
      <section className="card p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-black">找回密码问题</h2>
            <p className="mt-1 text-xs text-[#9A7A5D]">{q || '还没设置'}</p>
            <p className="mt-1 text-xs text-[#B79B80]">只有 owner 的密码能用这个问题找回</p>
          </div>
          <button type="button" className="btn btn-ghost px-4 py-2 text-sm" onClick={() => setEditing(true)}>
            修改
          </button>
        </div>
      </section>

      <section className="card p-5" style={{ borderColor: '#F0C8B8' }}>
        <h2 className="text-base font-black text-[#B4442C]">注销家庭</h2>
        <p className="mt-1 text-xs leading-relaxed text-[#9A7A5D]">
          会永久删除这个家庭的成员、{pointName}、心愿和兑换记录，且无法恢复。注销前需要验证 owner
          的找回密码问题答案；忘记答案就先在上面重设。请先确认已经导出需要保留的数据。
        </p>
        <button
          type="button"
          className="btn btn-plain mt-4 h-11 w-full text-sm font-black text-[#B4442C]"
          onClick={() => {
            setDangerOpen(true);
            setConfirmText('');
            setDangerAnswer('');
            setDangerError('');
          }}
        >
          注销这个家庭
        </button>
      </section>

      {editing ? (
        <div className="sheet-mask" onClick={() => !busy && setEditing(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-bar" />
            <h3 className="text-lg font-black">修改找回问题</h3>

            <label className="mt-4 block text-sm font-bold">问题</label>
            <select className="input mt-2" value={q} onChange={(e) => setQ(e.target.value)}>
              {questionOptions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>

            <label className="mt-3 block text-sm font-bold">答案</label>
            <input
              className="input mt-2"
              autoComplete="off"
              maxLength={40}
              placeholder="重新填一次答案"
              value={a}
              onChange={(e) => setA(e.target.value)}
            />
            <p className="mt-1 text-xs text-[#B79B80]">答案不区分大小写和空格</p>

            {error ? <p className="mt-3 text-sm font-bold text-[#E2603F]">{error}</p> : null}

            <button type="button" className="btn btn-accent mt-4 h-12 w-full" onClick={save} disabled={busy}>
              {busy ? (
                <span className="inline-flex items-center gap-2">
                  <Spinner size={16} light /> 保存中…
                </span>
              ) : (
                '保存'
              )}
            </button>
            <button type="button" className="btn btn-plain mt-2 h-11 w-full" onClick={() => setEditing(false)} disabled={busy}>
              算了
            </button>
          </div>
        </div>
      ) : null}

      {dangerOpen ? (
        <div className="sheet-mask" onClick={() => !dangerBusy && setDangerOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-bar" />
            <h3 className="text-lg font-black text-[#B4442C]">确认注销家庭</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#6F5848]">
              这个操作不可撤销，所有成员、{pointName}、心愿和兑换记录都会被删除。请输入「注销家庭」，并回答 owner
              的找回密码问题。
            </p>
            <input
              className="input mt-4"
              autoComplete="off"
              placeholder="注销家庭"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
            />

            <div className="mt-4 rounded-2xl px-4 py-3" style={{ background: '#FFF3E9' }}>
              <p className="text-xs font-bold text-[#B79B80]">找回密码问题</p>
              <p className="mt-1 text-sm font-black leading-relaxed text-[#6F5848]">
                {q || '还没设置找回问题'}
              </p>
            </div>
            <input
              className="input mt-3"
              autoComplete="off"
              maxLength={40}
              placeholder={q ? '填写问题答案' : '先设置找回问题'}
              value={dangerAnswer}
              onChange={(e) => setDangerAnswer(e.target.value)}
              disabled={!q}
            />
            {!q ? (
              <p className="mt-2 text-xs font-bold text-[#E2603F]">先在上方设置找回问题，才能注销家庭。</p>
            ) : null}
            {dangerError ? <p className="mt-3 text-sm font-bold text-[#E2603F]">{dangerError}</p> : null}
            <button
              type="button"
              className="btn mt-4 h-12 w-full text-sm font-black"
              style={{ background: '#B4442C', color: '#fff' }}
              onClick={removeFamily}
              disabled={dangerBusy || confirmText !== '注销家庭' || !q || !dangerAnswer.trim()}
            >
              {dangerBusy ? (
                <span className="inline-flex items-center gap-2">
                  <Spinner size={16} light /> 正在注销…
                </span>
              ) : (
                '永久注销家庭'
              )}
            </button>
            <button
              type="button"
              className="btn btn-plain mt-2 h-11 w-full"
              onClick={() => setDangerOpen(false)}
              disabled={dangerBusy}
            >
              取消
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
