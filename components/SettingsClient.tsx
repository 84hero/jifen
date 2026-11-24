'use client';

import { useState } from 'react';
import Spinner from './Spinner';
import { withBase } from '@/lib/base-path';
import { sayMessage, speak } from '@/lib/sfx';

type Member = {
  id: string;
  name: string;
  role: 'parent' | 'kid';
  emoji: string;
  color: string;
  hasPin: boolean;
  birthdate: string | null;
};

type Draft = { id: string | null; name: string; emoji: string; pin: string; birthdate: string };

const EMOJIS = ['👦', '👧', '🧒', '🐻', '🐰', '🦊', '🐯', '🐼', '🦄', '🌟', '🚀', '🍭', '🎨'];

function dateLabel(value: string | null): string {
  if (!value) return '生日未填';
  return `${value.slice(0, 4)}年${Number(value.slice(5, 7))}月${Number(value.slice(8, 10))}日`;
}

export default function SettingsClient({
  members,
  meId,
  isOwner,
  pointName = '积分',
}: {
  members: Member[];
  meId: string;
  isOwner: boolean;
  pointName?: string;
}) {
  const [rows, setRows] = useState<Member[]>(members);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const kids = rows.filter((m) => m.role === 'kid');

  function flash(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(''), 2200);
  }

  async function save() {
    if (!draft || busy) return;
    setError('');
    if (!draft.name.trim()) return setError('名字不能空着');
    if (!draft.birthdate) return setError('小朋友的生日要填');
    if (draft.pin && !/^\d{4}$/.test(draft.pin)) return setError('小朋友的支付密码要 4 位数字');

    setBusy(true);
    const payload = {
      id: draft.id ?? undefined,
      name: draft.name.trim(),
      emoji: draft.emoji,
      birthdate: draft.birthdate,
      pin: draft.pin || undefined,
    };
    const res = await fetch(withBase('/api/members'), {
      method: draft.id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    setBusy(false);
    if (!data.ok) {
      const msg = data.message ?? '保存失败';
      sayMessage(msg);
      setError(msg);
      return;
    }
    setDraft(null);
    const saved: Member = {
      id: draft.id ?? String(data.member?.id ?? ''),
      name: draft.name.trim(),
      role: 'kid',
      emoji: draft.emoji,
      color: '#FF8A3D',
      hasPin: Boolean(draft.pin) || Boolean(data.member?.hasPin),
      birthdate: draft.birthdate,
    };
    if (draft.id) {
      setRows((prev) => prev.map((m) => (m.id === draft.id ? { ...m, ...saved, hasPin: m.hasPin || saved.hasPin } : m)));
    } else {
      setRows((prev) => [...prev, saved]);
    }
    flash('已保存');
    speak('已保存');
  }

  async function remove(id: string) {
    if (busyKey) return;
    setBusyKey(`del-${id}`);
    try {
      const res = await fetch(withBase(`/api/members?id=${id}`), { method: 'DELETE' });
      const data = await res.json();
      if (!data.ok) {
        const msg = data.message ?? '删除失败';
        flash(msg);
        sayMessage(msg);
        return;
      }
      setConfirmDelete(null);
      setRows((prev) => prev.filter((m) => m.id !== id));
      flash('已删除');
      speak('已删除');
    } catch {
      flash('网络不太好，再试一次');
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <>
      <div className="space-y-4">
        <section className="card p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-black">小朋友</h2>
              <p className="mt-1 text-xs text-[#9A7A5D]">生日用来算年龄，也方便以后分龄安排</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost px-4 py-2 text-sm"
              onClick={() => {
                setError('');
                setDraft({ id: null, name: '', emoji: '👦', pin: '', birthdate: '' });
              }}
            >
              ＋ 添加
            </button>
          </div>

          <div className="mt-4 divide-y divide-[#F5EADB]">
            {kids.map((m) => (
              <div key={m.id} className="flex items-center gap-3 py-3">
                <span className="avatar h-11 w-11 text-xl" style={{ background: `${m.color}22` }}>
                  {m.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-black">
                    {m.name}
                    {m.id === meId ? <span className="ml-1 text-xs font-normal text-[#B79B80]">（我）</span> : null}
                  </p>
                  <p className="text-xs text-[#9A7A5D]">
                    {dateLabel(m.birthdate)} · {m.hasPin ? '已设支付密码' : '没设支付密码'}
                  </p>
                </div>
                <button
                  type="button"
                  className="text-xs font-bold text-[#A8621F]"
                  onClick={() => {
                    setError('');
                    setDraft({
                      id: m.id,
                      name: m.name,
                      emoji: m.emoji,
                      pin: '',
                      birthdate: m.birthdate ?? '',
                    });
                  }}
                >
                  编辑
                </button>
                {confirmDelete === m.id ? (
                  <span className="flex gap-2">
                    <button
                      type="button"
                      className="text-xs font-bold text-[#E2603F]"
                      onClick={() => remove(m.id)}
                      disabled={busyKey === `del-${m.id}`}
                    >
                      {busyKey === `del-${m.id}` ? (
                        <span className="inline-flex items-center gap-1">
                          <Spinner size={11} /> 删除中
                        </span>
                      ) : (
                        '确认'
                      )}
                    </button>
                    <button type="button" className="text-xs text-[#9A7A5D]" onClick={() => setConfirmDelete(null)}>
                      算了
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    className="text-xs font-bold text-[#C4A88C]"
                    onClick={() => setConfirmDelete(m.id)}
                  >
                    删除
                  </button>
                )}
              </div>
            ))}
            {kids.length === 0 ? <p className="py-4 text-center text-sm text-[#9A7A5D]">还没有小朋友</p> : null}
          </div>
        </section>

        {isOwner ? (
          <section className="card p-5">
            <h2 className="text-base font-black">导出数据</h2>
            <p className="mt-1 text-xs text-[#9A7A5D]">
              整站数据由系统每天自动备份，不需要家长手动操作。这里导出的只是本家庭的成员、{pointName}和心愿记录，不会包含其他家庭。
            </p>
            <a
              href={withBase('/api/data')}
              className="btn btn-plain mt-4 h-11 w-full text-sm"
              download
            >
              导出本家庭 JSON
            </a>
          </section>
        ) : null}

        <p className="px-2 text-xs leading-relaxed text-[#B79B80]">
          小朋友的 4 位密码是兑换心愿时的支付密码，由孩子自己在「我的」里设置；家长登录用手机号 + 密码。
        </p>
      </div>

      {draft ? (
        <div className="sheet-mask" onClick={() => !busy && setDraft(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-bar" />
            <h3 className="text-lg font-black">{draft.id ? '编辑小朋友' : '添加小朋友'}</h3>

            <label className="mt-4 block text-sm font-bold">名字</label>
            <input
              className="input mt-2"
              maxLength={12}
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />

            <p className="mt-3 text-sm font-bold">头像</p>
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setDraft({ ...draft, emoji: e })}
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xl ${
                    draft.emoji === e ? 'bg-[#FFE3C4] ring-2 ring-[#FFB56B]' : 'bg-[#FFF6EA]'
                  }`}
                >
                  {e}
                </button>
              ))}
            </div>

            <label className="mt-3 block text-sm font-bold">生日</label>
            <input
              type="date"
              className="input mt-2"
              max={new Date().toISOString().slice(0, 10)}
              value={draft.birthdate}
              onChange={(e) => setDraft({ ...draft, birthdate: e.target.value })}
            />
            <p className="mt-1 text-xs text-[#B79B80]">只用于算年龄和默认支付密码，不会展示给孩子</p>

            <label className="mt-3 block text-sm font-bold">支付密码（4 位，可不填）</label>
            <input
              className="input mt-2 text-center text-lg font-black tracking-[0.15em]"
              inputMode="numeric"
              maxLength={4}
              placeholder={draft.id ? '留空不修改' : '生日月日，如 1218'}
              value={draft.pin}
              onChange={(e) => setDraft({ ...draft, pin: e.target.value.replace(/\D/g, '').slice(0, 4) })}
            />
            <p className="mt-1 text-xs text-[#B79B80]">不填时默认用生日月日；孩子也可以之后自己在「我的」里修改</p>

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
