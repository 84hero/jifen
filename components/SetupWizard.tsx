'use client';

import { useState } from 'react';
import Spinner from './Spinner';
import { withBase } from '@/lib/base-path';
import { RESET_QUESTIONS } from '@/lib/reset-questions';
import { sayMessage, speak, sfxSuccess } from '@/lib/sfx';

const PARENT_EMOJIS = ['🧑', '👨', '👩', '👵', '👴', '🐻'];
const KID_EMOJIS = ['👦', '👧', '🧒', '🐻', '🐰', '🦊', '🐯', '🐼', '🦄', '🌟', '🚀', '🍭'];

type KidDraft = { name: string; emoji: string; birthdate: string };

function EmojiRow({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (e: string) => void;
  options: string[];
}) {
  return (
    <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
      {options.map((e) => (
        <button
          key={e}
          type="button"
          onClick={() => onChange(e)}
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xl transition ${
            value === e ? 'bg-[#FFE3C4] ring-2 ring-[#FFB56B]' : 'bg-[#FFF6EA]'
          }`}
        >
          {e}
        </button>
      ))}
    </div>
  );
}

export default function SetupWizard() {
  const [familyName, setFamilyName] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentEmoji, setParentEmoji] = useState('🧑');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [question, setQuestion] = useState('孩子妈妈的生日');
  const [answer, setAnswer] = useState('');
  const [kids, setKids] = useState<KidDraft[]>([
    { name: '', emoji: '👦', birthdate: '' },
    { name: '', emoji: '👧', birthdate: '' },
  ]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ code: string; shareUrl: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [step, setStep] = useState(0);

  const STEP_TITLES = ['认识一下', '登录账号', '找回密码', '添加小朋友'];

  function nextStep() {
    setError('');
    if (step === 0) {
      if (!parentName.trim()) return setError('先写上你的称呼，比如「妈妈」「爸爸」');
      setStep(1);
      return;
    }
    if (step === 1) {
      if (!/^1[3-9]\d{9}$/.test(phone)) return setError('手机号要填 11 位');
      if (password.length < 6) return setError('密码至少 6 位');
      if (/\s/.test(password)) return setError('密码里不能有空格');
      if (password !== password2) return setError('两次密码不一样，再确认一下');
      setStep(2);
      return;
    }
    if (step === 2) {
      if (!answer.trim()) return setError('问题答案要填，忘了密码就靠它');
      setStep(3);
    }
  }

  function backStep() {
    setError('');
    setStep((s) => Math.max(0, s - 1));
  }

  function updateKid(index: number, patch: Partial<KidDraft>) {
    setKids((prev) => prev.map((k, i) => (i === index ? { ...k, ...patch } : k)));
  }

  async function submit() {
    setError('');
    if (!parentName.trim()) return setError('先写上你的称呼，比如「妈妈」「爸爸」');
    if (!/^1[3-9]\d{9}$/.test(phone)) return setError('手机号要填 11 位');
    if (password.length < 6) return setError('密码至少 6 位');
    if (/\s/.test(password)) return setError('密码里不能有空格');
    if (password !== password2) return setError('两次密码不一样，再确认一下');
    if (!question.trim()) return setError('找回密码的问题不能空着');
    if (!answer.trim()) return setError('问题答案要填，忘了密码就靠它');
    const filledKids = kids.filter((k) => k.name.trim());
    if (filledKids.length === 0) return setError('至少添加一个小朋友');
    if (filledKids.some((k) => !k.birthdate)) return setError('每个小朋友都要填生日');

    setBusy(true);
    try {
      const res = await fetch(withBase('/api/setup'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          familyName: familyName.trim(),
          owner: { name: parentName.trim(), emoji: parentEmoji, phone, password },
          question: { question: question.trim(), answer: answer.trim() },
          kids: filledKids.map((k) => ({ name: k.name.trim(), emoji: k.emoji, birthdate: k.birthdate })),
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.message ?? '创建失败，再试一次');
        sayMessage(data.message ?? '创建失败，再试一次');
        return;
      }
      const shareUrl = `${window.location.origin}${withBase(`/entry?code=${data.code}`)}`;
      setCreated({ code: data.code, shareUrl });
      sfxSuccess();
      speak(`家庭创建好啦，编码是 ${data.code.split('').join('，')}`);
    } catch {
      setError('网络不太好，再试一次');
      sayMessage('网络不太好，再试一次');
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      speak('链接复制好啦，发给家里人吧');
    } catch {
      setError('复制失败，长按链接手动复制吧');
    }
  }

  if (created) {
    return (
      <div className="mx-auto w-full max-w-[560px] px-5 pb-24 pt-10">
        <div className="text-center text-5xl">🎉</div>
        <h1 className="mt-3 text-center text-[26px] font-black leading-tight">家已经建好了</h1>
        <p className="mt-2 text-center text-sm text-[#9A7A5D]">把这个链接发给家里人，孩子点开就能用</p>

        <section className="card mt-6 p-5">
          <p className="text-xs font-bold text-[#9A7A5D]">家庭编码</p>
          <p className="num mt-1 text-center text-3xl font-black tracking-[0.2em] text-[#A8621F]">{created.code}</p>
          <div className="divider my-4" />
          <p className="text-xs font-bold text-[#9A7A5D]">分享链接</p>
          <p className="mt-1 break-all text-sm font-bold text-[#2E5C4D]">{created.shareUrl}</p>
          <button type="button" onClick={copy} className="btn btn-plain mt-4 h-11 w-full text-sm">
            {copied ? '已复制 ✓' : '复制链接'}
          </button>
        </section>

        <a href={withBase('/parent')} className="btn btn-accent mt-4 h-12 w-full text-lg">
          进入家长中心
        </a>
        <p className="mt-3 text-center text-xs text-[#B79B80]">之后可在「设置 → 家庭」里再查看分享链接</p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[560px] px-5 pb-24 pt-8">
      <p className="text-sm font-bold tracking-wide text-[#B08A66]">第一次见面</p>
      <h1 className="mt-1 text-[24px] font-black leading-tight">我家的心愿罐</h1>

      <div className="mt-4 flex items-center gap-1.5">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-[#FFB56B]' : 'bg-[#F0E2D0]'}`}
          />
        ))}
      </div>
      <p className="mt-2 text-xs font-bold text-[#B79B80]">
        第 {step + 1} 步 / 共 4 步 · {STEP_TITLES[step]}
      </p>

      {step === 0 ? (
        <section className="card mt-4 p-5">
          <h2 className="text-base font-black">家庭创建者（owner）</h2>
          <p className="mt-1 text-xs text-[#9A7A5D]">owner 可以管所有人、加家长、重置密码</p>

          <label className="mt-4 block text-sm font-bold">家庭名字（可不填）</label>
          <input
            className="input mt-2"
            placeholder="比如：快乐一家"
            maxLength={20}
            value={familyName}
            onChange={(e) => setFamilyName(e.target.value)}
          />

          <label className="mt-3 block text-sm font-bold">怎么称呼你</label>
          <input
            className="input mt-2"
            placeholder="比如：妈妈 / 爸爸"
            value={parentName}
            maxLength={12}
            onChange={(e) => setParentName(e.target.value)}
          />

          <p className="mt-3 text-sm font-bold">选个头像</p>
          <EmojiRow value={parentEmoji} onChange={setParentEmoji} options={PARENT_EMOJIS} />
        </section>
      ) : null}

      {step === 1 ? (
        <section className="card mt-4 p-5">
          <h2 className="text-base font-black">登录账号和密码</h2>
          <p className="mt-1 text-xs text-[#9A7A5D]">以后用手机号 + 密码进家长中心</p>

          <label className="mt-4 block text-sm font-bold">手机号</label>
          <input
            className="input mt-2"
            inputMode="numeric"
            maxLength={11}
            placeholder="11 位手机号"
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
          />

          <label className="mt-4 block text-sm font-bold">密码（≥6 位）</label>
          <input
            type="password"
            className="input mt-2"
            autoComplete="new-password"
            maxLength={32}
            placeholder="••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <label className="mt-3 block text-sm font-bold">再输一次</label>
          <input
            type="password"
            className="input mt-2"
            autoComplete="new-password"
            maxLength={32}
            placeholder="••••••"
            value={password2}
            onChange={(e) => setPassword2(e.target.value)}
          />
          <p className="mt-2 text-xs text-[#B79B80]">这是家长登录密码，不是孩子的支付密码</p>
        </section>
      ) : null}

      {step === 2 ? (
        <section className="card mt-4 p-5">
          <h2 className="text-base font-black">忘记密码时用来找回</h2>
          <p className="mt-1 text-xs text-[#9A7A5D]">选一个问题，答案只有你们家知道</p>

          <label className="mt-4 block text-sm font-bold">问题</label>
          <select className="input mt-2" value={question} onChange={(e) => setQuestion(e.target.value)}>
            {RESET_QUESTIONS.map((item) => (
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
            placeholder="填一个只有家人知道的答案"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
          />
          <p className="mt-1 text-xs text-[#B79B80]">答案不区分大小写和空格，忘了密码就答这个</p>
        </section>
      ) : null}

      {step === 3 ? (
        <section className="card mt-4 p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-black">小朋友</h2>
              <p className="mt-1 text-xs text-[#9A7A5D]">孩子打开就能看自己的积分，不用登录</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost px-4 py-2 text-sm"
              onClick={() => setKids([...kids, { name: '', emoji: '🧒', birthdate: '' }])}
            >
              ＋ 加一个
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {kids.map((kid, index) => (
              <div key={index} className="rounded-2xl bg-[#FFF8F0] p-4">
                <div className="flex items-center gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-xs font-black text-[#B08A66]">
                    {index + 1}
                  </span>
                  <input
                    className="input flex-1"
                    placeholder="小朋友的名字"
                    maxLength={12}
                    value={kid.name}
                    onChange={(e) => updateKid(index, { name: e.target.value })}
                  />
                  {kids.length > 1 ? (
                    <button
                      type="button"
                      className="shrink-0 px-1 text-lg text-[#C4A88C]"
                      onClick={() => setKids(kids.filter((_, i) => i !== index))}
                      aria-label="删除"
                    >
                      ×
                    </button>
                  ) : null}
                </div>
                <EmojiRow value={kid.emoji} onChange={(emoji) => updateKid(index, { emoji })} options={KID_EMOJIS} />
                <label className="mt-3 block text-sm font-bold">生日</label>
                <input
                  type="date"
                  className="input mt-2"
                  max={new Date().toISOString().slice(0, 10)}
                  value={kid.birthdate}
                  onChange={(e) => updateKid(index, { birthdate: e.target.value })}
                />
                <p className="mt-1 text-xs text-[#B79B80]">默认支付密码会用生日月日，孩子端不会显示具体生日</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {error ? <p className="mt-4 text-center text-sm font-bold text-[#E2603F]">{error}</p> : null}

      <div className="mt-4 flex gap-3">
        {step > 0 ? (
          <button type="button" onClick={backStep} disabled={busy} className="btn btn-plain h-14 flex-1 text-base">
            上一步
          </button>
        ) : null}
        {step < 3 ? (
          <button type="button" onClick={nextStep} className="btn btn-accent h-14 flex-[2] text-lg">
            下一步
          </button>
        ) : (
          <button type="button" onClick={submit} disabled={busy} className="btn btn-accent h-14 flex-[2] text-lg">
            {busy ? (
              <span className="inline-flex items-center gap-2">
                <Spinner size={18} light /> 正在创建…
              </span>
            ) : (
              '完成注册'
            )}
          </button>
        )}
      </div>
      <p className="mt-3 text-center text-xs text-[#B79B80]">完成后会生成 5 位家庭编码，分享给家里人</p>
    </div>
  );
}
