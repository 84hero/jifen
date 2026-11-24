'use client';

import { useEffect, useState } from 'react';
import { withBase } from '@/lib/base-path';
import { sayMessage, sfxSuccess, speak } from '@/lib/sfx';

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const iosStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return iosStandalone || window.matchMedia('(display-mode: standalone)').matches;
}

function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua)) return true;
  // iPadOS 13+ 伪装成 Mac，用触点数区分
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
}

export default function AddToHome({ code, familyName }: { code: string; familyName: string }) {
  const [installed, setInstalled] = useState(false);
  const [promptEvent, setPromptEvent] = useState<InstallPrompt | null>(null);
  const [guide, setGuide] = useState<'ios' | 'other' | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setInstalled(isStandalone());

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e as InstallPrompt);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
      setGuide(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  function shareUrl(): string {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}${withBase(`/entry?code=${code}`)}`;
  }

  async function add() {
    if (busy || installed) return;
    if (promptEvent) {
      setBusy(true);
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice?.outcome === 'accepted') {
          setInstalled(true);
          sfxSuccess();
          speak('已经添加到桌面啦');
        }
        setPromptEvent(null);
      } catch {
        setGuide(isIOS() ? 'ios' : 'other');
      } finally {
        setBusy(false);
      }
      return;
    }
    setGuide(isIOS() ? 'ios' : 'other');
  }

  async function copy() {
    const url = shareUrl();
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      speak('链接复制好啦');
    } catch {
      sayMessage('复制失败，长按手动复制吧');
    }
  }

  return (
    <>
      <section className="card p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-black">家庭与桌面</h2>
            <p className="mt-1 text-xs text-[#9A7A5D]">
              {familyName} · 家长和孩子都用这个链接，加到桌面后像 App 一样全屏打开
            </p>
          </div>
          {installed ? <span className="chip text-[11px]">已添加</span> : null}
        </div>

        <button
          type="button"
          onClick={add}
          disabled={installed || busy}
          className={`btn mt-4 h-11 w-full text-sm ${installed ? 'btn-plain' : 'btn-accent'}`}
        >
          {installed ? '已经在桌面上了 ✓' : busy ? '正在添加…' : promptEvent ? '一键添加到桌面' : '添加到桌面'}
        </button>
        <button type="button" onClick={copy} className="btn btn-plain mt-2 h-11 w-full text-sm">
          {copied ? '已复制 ✓' : '复制家庭链接'}
        </button>
        <p className="mt-2 text-center text-xs text-[#B79B80]">
          {installed ? '想换手机用？把家庭链接复制过去重新添加即可' : '需要在手机或 iPad 上打开这个链接再添加'}
        </p>
      </section>

      {guide ? (
        <div className="sheet-mask" onClick={() => setGuide(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-bar" />
            <h3 className="text-lg font-black">添加到桌面</h3>
            {guide === 'ios' ? (
              <ol className="mt-4 space-y-3 text-sm text-[#5A4535]">
                <li>
                  1. 用 <b>Safari</b> 打开这个家庭链接（微信里打开的要先点右上角「在浏览器打开」）
                </li>
                <li>
                  2. 点底部中间的 <b>分享</b> 按钮 <span aria-hidden>⬆️</span>
                </li>
                <li>
                  3. 往下找到 <b>「添加到主屏幕」</b>，点右上角「添加」
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-3 text-sm text-[#5A4535]">
                <li>
                  1. 用 <b>Chrome</b> 等浏览器打开这个家庭链接（微信里打开的要先点「在浏览器打开」）
                </li>
                <li>
                  2. 点右上角 <b>⋮ 菜单</b>
                </li>
                <li>
                  3. 选 <b>「添加到主屏幕」</b> 或 <b>「安装应用」</b>，再点「添加」
                </li>
              </ol>
            )}

            <button type="button" onClick={copy} className="btn btn-accent mt-5 h-12 w-full">
              {copied ? '已复制 ✓' : '先复制家庭链接'}
            </button>
            <button type="button" onClick={() => setGuide(null)} className="btn btn-plain mt-2 h-11 w-full">
              知道了
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
