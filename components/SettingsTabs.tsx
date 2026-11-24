'use client';

import { useState } from 'react';

const TABS = [
  { key: 'family', label: '家庭', icon: '🏠' },
  { key: 'members', label: '成员', icon: '👨‍👩‍👧‍👦' },
  { key: 'rewards', label: '奖励', icon: '⭐' },
  { key: 'security', label: '安全', icon: '🔐' },
  { key: 'about', label: '关于', icon: 'ℹ️' },
] as const;

type TabKey = (typeof TABS)[number]['key'];

export default function SettingsTabs({ sections }: { sections: Record<TabKey, React.ReactNode> }) {
  const [tab, setTab] = useState<TabKey>('family');

  return (
    <>
      <div className="sticky top-0 z-20 -mx-4 bg-[rgba(255,248,238,0.86)] px-4 py-2 backdrop-blur">
        <div className="flex gap-2 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-black transition ${
                tab === t.key ? 'bg-white text-[#0E8C7F] shadow' : 'bg-white/60 text-[#7E9A92]'
              }`}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 space-y-4">
        {TABS.map((t) => (
          <div key={t.key} hidden={tab !== t.key}>
            {sections[t.key]}
          </div>
        ))}
      </div>
    </>
  );
}
