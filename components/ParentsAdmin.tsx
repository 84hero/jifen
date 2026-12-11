'use client';

import { useState } from 'react';
import Spinner from './Spinner';
import { withBase } from '@/lib/base-path';
import { maskPhone } from '@/lib/mask';
import { sayMessage, sfxSuccess, speak } from '@/lib/sfx';

type Parent = {
  id: string;
  name: string;
  emoji: string;
  color: string;
  phone: string | null;
  isOwner: boolean;
};

type Mode = 'add' | 'reset' | 'edit' | null;

const PRESET_NAMES: { label: string; emoji: string }[] = [
  { label: '爸爸', emoji: '👨' },
  { label: '妈妈', emoji: '👩' },
  { label: '爷爷', emoji: '👴' },
  { label: '奶奶', emoji: '👵' },
  { label: '姥姥', emoji: '👵' },
  { label: '姥爷', emoji: '👴' },
  { label: '叔叔', emoji: '🧑' },
  { label: '阿姨', emoji: '🧑' },
];

export default function ParentsAdmin({
  parents: initialParents,
  meId,
  isOwner,
}: {
  parents: Parent[];
  meId: string;
  isOwner: boolean;
}) {
  const [parents, setParents] = useState<Parent[]>(initialParents);
  const [mode, setMode] = useState<Mode>(null);
  const [targetId, setTargetId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🧑');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');

  function openAdd() {
    setMode('add');
    setTargetId(null);
    setName('');
    setEmoji('🧑');
    setPhone('');
    setPassword('');
    setPassword2('');
    setError('');
  }

  function openReset(target: Parent) {
    setMode('reset');
    setTargetId(target.id);
    // 重置走成员 id，不需要也不使用完整号码
    setPhone('');
    setPassword('');
    setPassword2('');
    setError('');
  }

  function openEdit(target: Parent) {
    setMode('edit');
    setTargetId(target.id);
    setName(target.name);
    setEmoji(target.emoji);
    // 不预填完整号码：接口只下发掩码，改号时由用户重新输入，留空即保持不变
    setPhone('');
    setPassword('');
    setPassword2('');
    setError('');
  }

  function close() {
    if (busy) return;
    setMode(null);
    setTargetId(null);
    setError('');
  }

  function flash(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(''), 2200);
  }

  async function submit() {
    if (busy) return;
    setError('');

    if (mode === 'edit') {
      if (!targetId) return setError('没有找到这个家长');
      if (!name.trim()) return setError('称呼不能空着');
      const nextPhone = phone.trim();
      if (nextPhone && !/^1[3-9]\d{9}$/.test(nextPhone)) return setError('手机号要填 11 位，不想改就留空');
      setBusy(true);
      try {
        const res = await fetch(withBase('/api/members'), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: targetId,
            name: name.trim(),
            emoji,
            ...(nextPhone ? { phone: nextPhone } : {}),
          }),
        });
        const data = await res.json();
        if (!data.ok) {
          const msg = data.message ?? '保存失败';
          sayMessage(msg);
          setError(msg);
          return;
        }
        setParents((prev) =>
          prev.map((row) =>
            row.id === targetId
              ? { ...row, name: name.trim(), emoji, phone: nextPhone ? maskPhone(nextPhone) : row.phone }
              : row,
          ),
        );
        setMode(null);
        setTargetId(null);
        sfxSuccess();
        speak('家长资料改好了');
        flash('家长资料已经更新');
      } catch {
        setError('网络不太好，再试一次');
        sayMessage('网络不太好，再试一次');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'add' && !/^1[3-9]\d{9}$/.test(phone)) return setError('手机号要填 11 位');
    if (password.length < 6) return setError('密码至少 6 位');
    if (password !== password2) return setError('两次输入的密码不一样');
    if (mode === 'add' && !name.trim()) return setError('先填家长称呼');

    setBusy(true);
    try {
      const res = await fetch(withBase('/api/parents'), {
        method: mode === 'add' ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          mode === 'add'
            ? { name: name.trim(), emoji, phone, password }
            : { id: targetId, newPassword: password },
        ),
      });
      const data = await res.json();
      if (!data.ok) {
        const msg = data.message ?? '保存失败';
        sayMessage(msg);
        setError(msg);
        return;
      }
      setMode(null);
      if (data.loggedOut) {
        setToast('密码已经重置，请重新登录');
        window.setTimeout(() => {
          window.location.href = withBase('/login');
        }, 900);
        return;
      }
      sfxSuccess();
      speak(mode === 'add' ? '家长添加好啦' : '密码重置好啦');
      flash(mode === 'add' ? '家长添加好了' : '密码已经重置');
      if (mode === 'add' && data.member) {
        setParents((prev) => [
          ...prev,
          {
            id: String(data.member.id),
            name: name.trim(),
            emoji,
            color: '#2FB6A8',
            phone,
            isOwner: false,
          },
        ]);
      }
    } catch {
      setError('网络不太好，再试一次');
      sayMessage('网络不太好，再试一次');
    } finally {
      setBusy(false);
    }
  }

  const currentPhone = parents.find((p) => p.id === targetId)?.phone ?? '';

  return (
    <>
      <section className="card p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-black">家长账号</h2>
            <p className="mt-1 text-xs text-[#9A7A5D]">
              {isOwner ? 'owner 可以添加家长、编辑资料、重置密码' : '只有 owner 能添加家长或修改其他家长资料'}
            </p>
          </div>
          {isOwner ? (
            <button type="button" className="btn btn-ghost px-4 py-2 text-sm" onClick={openAdd}>
              ＋ 加家长
            </button>
          ) : null}
        </div>

        <div className="mt-4 divide-y divide-[#EAF2EF]">
          {parents.map((p) => (
            <div key={p.id} className="flex items-center gap-3 py-3">
              <span className="avatar h-11 w-11 text-xl" style={{ background: `${p.color}22` }}>
                {p.emoji}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-black">
                  {p.name}
                  {p.isOwner ? <span className="chip ml-2 text-[10px]">owner</span> : null}
                  {p.id === meId ? <span className="ml-1 text-xs font-normal text-[#B79B80]">（我）</span> : null}
                </p>
                <p className="num text-xs text-[#9A7A5D]">{p.phone ? maskPhone(p.phone) : '还没填手机号'}</p>
              </div>
              {isOwner ? (
                <button
                  type="button"
                  className="text-xs font-bold text-[#7E9A92]"
                  onClick={() => openEdit(p)}
                >
                  编辑
                </button>
              ) : null}
              {isOwner ? (
                <button
                  type="button"
                  className="text-xs font-bold text-[#A8621F]"
                  onClick={() => openReset(p)}
                  disabled={!p.phone}
                >
                  重置密码
                </button>
              ) : null}
              {isOwner ? (
                <button
                  type="button"
                  className="text-xs font-bold text-[#C4A88C]"
                  onClick={async () => {
                    const res = await fetch(withBase(`/api/parents?id=${p.id}`), { method: 'DELETE' });
                    const data = await res.json();
                    if (!data.ok) {
                      sayMessage(data.message ?? '删除失败');
                      flash(data.message ?? '删除失败');
                      return;
                    }
                    speak('家长已经移除');
                    setParents((prev) => prev.filter((row) => row.id !== p.id));
                  }}
                  disabled={p.isOwner}
                >
                  移除
                </button>
              ) : null}
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-[#B79B80]">家长登录：自己的手机号 + 密码</p>
      </section>

      {mode ? (
        <div className="sheet-mask" onClick={close}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-bar" />
            <h3 className="text-lg font-black">
              {mode === 'add' ? '添加家长' : mode === 'edit' ? '编辑家长资料' : '重置家长密码'}
            </h3>

            {mode !== 'reset' ? (
              <>
                <label className="mt-4 block text-sm font-bold">称呼</label>
                <input
                  className="input mt-2"
                  maxLength={12}
                  placeholder="比如：妈妈"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                  {PRESET_NAMES.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setName(p.label);
                        setEmoji(p.emoji);
                      }}
                      className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-black transition ${
                        name === p.label ? 'bg-[#DFF1EC] text-[#0E8C7F] ring-1 ring-[#8FC9BD]' : 'bg-[#F1F8F6] text-[#7E9A92]'
                      }`}
                    >
                      {p.emoji} {p.label}
                    </button>
                  ))}
                </div>
                <p className="mt-3 text-sm font-bold">头像</p>
                <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                  {['🧑', '👨', '👩', '👵', '👴', '🐻'].map((e) => (
                    <button
                      key={e}
                      type="button"
                      onClick={() => setEmoji(e)}
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xl ${
                        emoji === e ? 'bg-[#DFF1EC] ring-2 ring-[#8FC9BD]' : 'bg-[#F1F8F6]'
                      }`}
                    >
                      {e}
                    </button>
                  ))}
                </div>
              </>
            ) : null}

            {mode === 'edit' ? (
              <>
                <label className="mt-4 block text-sm font-bold">手机号（登录用）</label>
                <p className="mt-1 text-xs text-[#9A7A5D]">
                  当前 {currentPhone ? maskPhone(currentPhone) : '未设置'}；要换号就输入新的 11 位号码，不改就留空。
                </p>
                <input
                  className="input mt-2"
                  inputMode="numeric"
                  maxLength={11}
                  placeholder="留空则不修改"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
                />
              </>
            ) : null}

            {mode === 'add' ? (
              <>
                <label className="mt-4 block text-sm font-bold">家长手机号</label>
                <input
                  className="input mt-2"
                  inputMode="numeric"
                  maxLength={11}
                  placeholder="11 位手机号"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
                />
              </>
            ) : null}

            {mode === 'reset' ? (
              <p className="mt-4 text-sm text-[#7E9A92]">
                正在重置 {parents.find((p) => p.id === targetId)?.name ?? '这位家长'} 的密码（
                {currentPhone ? maskPhone(currentPhone) : '未设置手机号'}）。
              </p>
            ) : null}

            {mode !== 'edit' ? (
              <>
                <label className="mt-3 block text-sm font-bold">
                  {mode === 'add' ? '初始密码（≥6 位）' : '新密码（≥6 位）'}
                </label>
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
              </>
            ) : null}

            {error ? <p className="mt-3 text-sm font-bold text-[#E2603F]">{error}</p> : null}

            <button type="button" className="btn btn-accent mt-4 h-12 w-full" onClick={submit} disabled={busy}>
              {busy ? (
                <span className="inline-flex items-center gap-2">
                  <Spinner size={16} light /> 保存中…
                </span>
              ) : mode === 'add' ? (
                '添加家长'
              ) : mode === 'edit' ? (
                '保存资料'
              ) : (
                '重置密码'
              )}
            </button>
            <button type="button" className="btn btn-plain mt-2 h-11 w-full" onClick={close} disabled={busy}>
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
