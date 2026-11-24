'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export default function FamilyCodeForm({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  function go() {
    const value = code.trim();
    if (!/^[A-Za-z0-9]{5}$/.test(value)) {
      setError('家庭编码是 5 位字母或数字，看看爸爸妈妈发的链接');
      return;
    }
    router.push(`/entry?code=${value}`);
  }

  return (
    <div className={compact ? '' : 'card mt-6 p-5'}>
      {compact ? null : (
        <>
          <h2 className="text-base font-black">输入家庭编码</h2>
          <p className="mt-1 text-xs text-[#9A7A5D]">编码在家人分享的链接里，比如 /Ab3Xy</p>
        </>
      )}
      <div className="mt-3 flex gap-2">
        <input
          className="input flex-1 text-center text-lg font-black tracking-[0.25em]"
          placeholder="Ab3Xy"
          maxLength={5}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 5));
            setError('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') go();
          }}
        />
        <button type="button" className="btn btn-accent h-12 px-5 text-sm" onClick={go}>
          进入
        </button>
      </div>
      {error ? <p className="mt-2 text-xs font-bold text-[#E2603F]">{error}</p> : null}
    </div>
  );
}
